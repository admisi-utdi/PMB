/** Penjelasan isi dokumen; format dan kewajiban tetap mengikuti pengaturan persyaratan. */
export function petunjukDokumenPendaftaran(jenis:string,nama:string){
 const key=`${jenis} ${nama}`.toLowerCase().replaceAll('_',' ');
 if(/pas foto|pasfoto/.test(key))return "Foto wajah terbaru, menghadap kamera, dengan latar polos.";
 if(/bebas narkoba/.test(key))return "Surat hasil pemeriksaan bebas narkoba atas namamu.";
 if(/kartu keluarga|\bkk\b/.test(key))return "Unggah KK lengkap dengan data keluarga yang terbaca.";
 if(/rapor|raport/.test(key))return "Halaman nilai rapor sesuai semester yang diminta.";
 if(/utbk/.test(key))return "Dokumen hasil UTBK dengan nama dan skor yang terbaca.";
 if(/\btka\b/.test(key))return "Dokumen hasil TKA dengan nama dan hasil yang terbaca.";
 if(/transkrip/.test(key))return "Daftar mata kuliah dan nilai dari kampus asal.";
 if(/ijazah|\bskl\b/.test(key))return "Bukti kelulusan: ijazah atau Surat Keterangan Lulus (SKL), sesuai permintaan.";
 if(/\bktp\b|paspor/.test(key))return "Identitas lengkap dan terbaca, tanpa terpotong.";
 if(/prestasi|sertifikat/.test(key))return "Bukti prestasi dengan nama dan pencapaian yang terbaca.";
 if(/desil|dtks|dtsen|bansos/.test(key))return "Bukti kelompok kesejahteraan keluarga sesuai persyaratan.";
 if(/kerja|pengalaman/.test(key))return "Bukti pekerjaan/pengalaman atas namamu.";
 if(/portofolio|rpl/.test(key))return "Bukti pembelajaran atau pengalaman untuk asesmen RPL.";
 if(/memo/.test(key))return "Memo atau dokumen penetapan yang mendukung pengajuanmu.";
 return `Unggah ${nama.toLowerCase()} yang lengkap dan terbaca.`;
}
