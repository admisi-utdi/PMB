# Audit NIM

Menu **Proses PMB → Audit NIM**, tepat di bawah **NIM**, tersedia untuk Admin. Halaman ini hanya membaca data dan tidak menerbitkan, mengubah, mencadangkan, atau melepaskan nomor.

- Tab mengikuti semua prodi di master, termasuk S2.
- Pilihan tahun akademik memisahkan cohort. Seluruh gelombang/semester pada tahun yang sama memakai peta urutan yang sama, sesuai prefix NIM.
- Tampil 20 **urutan** per halaman. Rentang awal 001–035. Urutan tertinggi 036 memperluas rentang menjadi 045, 046 menjadi 055, dan seterusnya, maksimal 999 sesuai format tiga digit urutan.
- Kelas pagi dan karyawan berbagi urutan. Nomor kosong belum mempunyai digit kelas; halaman tidak mengarang NIM lengkap untuk slot kosong.
- Kolom dipisahkan menjadi **Urutan, NIM, Nama, No Daftar, Kelas, Status**.
- Filter tersedia untuk keenam kolom. Urutan dicari secara tepat (001 sama dengan 1); NIM dan nomor daftar dapat dicari sebagian, sedangkan nama tidak membedakan huruf besar/kecil. Filter gabungan harus cocok pada pemilik saat ini yang sama. Riwayat pemilik lama tetap tersedia melalui **Riwayat**, tetapi tidak termasuk pencarian pemakaian saat ini.
- Filter kelas membedakan Pagi, Karyawan (malam), Tanpa pembagian kelas (S2), dan Belum dialokasikan. Filter status mengikuti empat status audit di bawah. **Reset filter** mengosongkan semua filter sekaligus.
- Penyaringan dilakukan sebelum pagination; pencarian tetap menemukan data di halaman berikutnya. Tampil maksimal 20 hasil per halaman dan kembali ke halaman pertama saat filter berubah.
- **Terpakai**: NIM berlaku, disertai nama, nomor pendaftaran dan kelas.
- **Kosong**: belum dialokasikan atau sudah dilepas dan dapat digunakan ulang. Riwayat pelepasan tetap dapat dibuka.
- **Dicadangkan · koreksi**: NIM lama tersimpan akibat koreksi penerimaan dan tidak boleh dianggap sebagai urutan bebas.
- **Periksa benturan**: lebih dari satu NIM berlaku pada satu urutan bersama, atau ada NIM berlaku sekaligus catatan pencadangan pada urutan itu.
- **Riwayat** menampilkan tanggal/jam daftar, validasi lunas biaya pendaftaran, validasi lunas registrasi pertama, serta perpindahan prodi bila ada (prodi lama → baru dan waktu koreksi). Waktu memakai WIB. Pembayaran mengikuti tagihan aktif, dengan metode Manual/VA/Pengalihan jika tercatat; waktu validasi merupakan waktu pencatatan lunas, bukan perkiraan waktu transfer. Jika waktu belum tercatat, halaman menyatakannya tanpa mengarang tanggal.
- Riwayat tidak mengulang NIM/nama/nomor daftar pemilik saat ini yang sudah ada dalam kolom. Jika urutan pernah dipakai calon lain, identitas pemilik sebelumnya tetap dicantumkan sebagai pembeda. Catatan ganda pada urutan untuk pendaftaran yang sama digabung agar peristiwanya tidak berulang.
- Perubahan nama/kelas pada prodi yang sama tidak ditampilkan sebagai perpindahan prodi. Tagihan lama yang dinonaktifkan setelah koreksi tidak disalahartikan sebagai tagihan saat ini.
- Nomor dengan format/urutan di luar pola ditampilkan sebagai temuan terpisah.
- **Muat ulang** mengambil snapshot baru dan mempertahankan tab/tahun yang dipilih. Waktu snapshot ditampilkan agar audit tidak dianggap sebagai data yang terus berubah otomatis.

RPC `audit_urutan_nim_pmb` dibatasi Admin aktif. Calon, Operator dan anonim tidak dapat membaca audit melalui RPC. Fungsi tidak melakukan penulisan.

Migrasi: `20261229065953_audit_urutan_nim_admin.sql`, `20261229071837_riwayat_pendaftaran_audit_nim.sql`.

Uji: `scripts/check-audit-nim.cjs`, `scripts/check-audit-nim-db.mjs`, `scripts/check-audit-nim-ui.cjs`. Termasuk batas 35/36/45/46/999, kelas bersama, nomor dilepas/dipakai ulang/dicadangkan, pembatasan akses, pemisahan tahun/prodi, enam kolom, filter gabungan lintas halaman, hasil kosong, reset filter, serta HP/desktop.
