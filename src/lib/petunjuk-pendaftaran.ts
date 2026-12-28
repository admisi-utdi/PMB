/** Penjelasan isi dokumen; format dan kewajiban tetap mengikuti pengaturan persyaratan. */
export function petunjukDokumenPendaftaran(jenis:string,nama:string){
 const key=`${jenis} ${nama}`.toLowerCase().replaceAll('_',' ');
 if(/pas foto|pasfoto/.test(key))return 'Pas foto adalah foto diri untuk identitas calon mahasiswa. Gunakan foto wajah terbaru dengan latar polos, menghadap kamera, dan wajah terlihat jelas. Bukan foto bersama atau swafoto dengan filter. Jika bertanda “jika sudah ada”, foto boleh diunggah nanti pada tahap registrasi sesuai ketentuan pilihanmu.';
 if(/bebas narkoba/.test(key))return 'Surat keterangan hasil pemeriksaan bebas narkoba atas namamu dari fasilitas kesehatan. Unggah seluruh halaman surat dengan nama dan hasil pemeriksaan yang terbaca.';
 if(/kartu keluarga|\bkk\b/.test(key))return 'Kartu Keluarga (KK) adalah dokumen yang memuat anggota keluarga dan NIK masing-masing. Unggah halaman lengkap; pastikan nama dan nomor identitas terbaca, bukan hanya potongan namamu.';
 if(/rapor|raport/.test(key))return 'Rapor adalah laporan nilai dari sekolah. Unggah halaman nilai semester yang diminta pada keterangan berkas ini. Pastikan identitas siswa, semester, dan nilainya terbaca.';
 if(/utbk/.test(key))return 'Unggah sertifikat atau dokumen hasil Ujian Tulis Berbasis Komputer (UTBK) milikmu. Pastikan nama peserta dan skor terlihat jelas.';
 if(/\btka\b/.test(key))return 'Unggah dokumen hasil Tes Kemampuan Akademik (TKA) milikmu. Pastikan nama peserta dan hasilnya terbaca.';
 if(/transkrip/.test(key))return 'Transkrip adalah daftar mata kuliah dan nilai dari perguruan tinggi asal. Unggah seluruh halaman yang diminta agar mata kuliah, nilai, dan identitasmu terbaca.';
 if(/ijazah|\bskl\b/.test(key))return 'Ijazah adalah bukti resmi bahwa kamu telah lulus. SKL adalah Surat Keterangan Lulus dari sekolah atau kampus. Unggah dokumen sesuai jenis yang diminta; pastikan nama dan asal pendidikan terbaca.';
 if(/\bktp\b|paspor/.test(key))return 'Unggah identitas sesuai jenis dokumen yang diminta. Pastikan foto, nama, nomor identitas, dan data lainnya terbaca tanpa terpotong.';
 if(/prestasi|sertifikat/.test(key))return 'Unggah bukti prestasi atau sertifikat yang kamu ajukan. Pastikan nama, penyelenggara, jenis kegiatan, dan pencapaiannya terbaca.';
 if(/desil|dtks|dtsen|bansos/.test(key))return 'Unggah bukti data kesejahteraan keluarga sesuai keterangan yang diminta. Desil menunjukkan kelompok tingkat kesejahteraan. Pastikan identitas keluarga dan informasi kelompoknya terbaca.';
 if(/kerja|pengalaman/.test(key))return 'Unggah surat atau bukti pengalaman kerja sesuai persyaratan ini. Pastikan identitasmu, instansi, dan informasi pekerjaan yang diminta terbaca.';
 if(/portofolio|rpl/.test(key))return 'Unggah bukti pendidikan, pelatihan, atau pengalaman yang diminta untuk asesmen Rekognisi Pembelajaran Lampau (RPL). Bukti diperiksa petugas; pengakuan pembelajaran mengikuti hasil asesmen.';
 if(/memo/.test(key))return 'Unggah dokumen penetapan atau memo pendukung yang sesuai dengan pengajuanmu. Pastikan nama dan isi ketetapannya terbaca.';
 return `Unggah ${nama.toLowerCase()} atas nama atau sesuai data calon. Baca ketentuan di bawah; pastikan semua halaman yang diminta lengkap, jelas, dan tidak terpotong.`;
}
