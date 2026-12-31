export type KipContent={
 versi:2;
 judul:string;
 pengantar:string;
 tentang:string;
 syarat:string[];
 manfaat:string[];
 seleksi:string[];
 alur:string[];
 berkasWajib:string[];
 berkasTambahan:string[];
 petunjukBerkas:string;
 jadwal:string;
 tautanResmi:string;
 catatan:string;
};

export const DEFAULT_KIP:KipContent={
 versi:2,
 judul:'KIP Kuliah di UTDI',
 pengantar:'Dukungan biaya pendidikan dan biaya hidup bagi calon mahasiswa yang memenuhi ketentuan ekonomi dan akademik.',
 tentang:'KIP Kuliah merupakan bagian dari Program Indonesia Pintar. Calon mengikuti seleksi dan verifikasi sebelum ditetapkan sebagai penerima bantuan.',
 syarat:['Warga Negara Indonesia (WNI).','Lulusan SMA, SMK, atau MA dalam dua tahun terakhir.','Wajib mengunggah bukti Desil DTSEN. Desil 5–6 memerlukan verifikasi Admisi.','Lolos pemeriksaan administrasi, Tes Potensi Akademik, dan wawancara.'],
 manfaat:['Bagi penerima yang ditetapkan, biaya kuliah IPI, SPP, dan biaya variabel dibebaskan.','Bantuan biaya hidup diberikan sesuai ketentuan program hingga delapan semester.'],
 seleksi:['Tes Potensi Akademik daring mencakup kemampuan verbal, numerik, dan penalaran.','Wawancara daring membahas motivasi, komitmen kuliah, kondisi ekonomi keluarga, dan kesiapan mengikuti proses.'],
 alur:['Buat akun PMB UTDI, pilih prodi dan paket KIP yang tersedia, lalu kirim pendaftaran.','Ikuti petunjuk panitia pada akun dan kontak yang didaftarkan.','Daftar pada portal resmi KIP Kuliah melalui jalur yang ditentukan pemerintah ketika dibuka.','Ikuti Tes Potensi Akademik dan wawancara sesuai jadwal panitia.','Jika diminta, unggah dokumen untuk pemeriksaan kelayakan.','Pantau hasil seleksi, lalu ikuti registrasi PMB hingga penetapan penerima KIP dan NIM.'],
 berkasWajib:['Bukti Desil DTSEN.','Kartu peserta dan formulir KIP Kuliah dari portal resmi.','KTP, atau surat keterangan desa bagi yang belum memiliki KTP.','Rapor sekolah dan ijazah atau surat keterangan lulus.','Kartu Keluarga.','Bukti kepemilikan rekening listrik; bila menumpang atau kontrak, siapkan surat pernyataan.','Tagihan PBB terbaru; bila tidak ada, siapkan surat pernyataan.'],
 berkasTambahan:['Sertifikat prestasi, jika ada.'],
 petunjukBerkas:'Siapkan pindai dokumen asli. Panitia akan memberi petunjuk penggabungan dan pengunggahan berkas setelah tahap seleksi.',
 jadwal:'Jadwal seleksi KIP untuk periode ini belum ditetapkan. Pantau pengumuman panitia dan periode PMB yang aktif.',
 tautanResmi:'https://kip-kuliah.kemdiktisaintek.go.id/',
 catatan:'Paket KIP mengikuti prodi dan gelombang yang dibuka. Biaya serta status bantuan yang berlaku mengikuti hasil seleksi dan ketetapan kampus.',
};

// Selaraskan naskah bawaan lama yang sudah tersimpan di konfigurasi atau CMS.
export function selaraskanDesilKip(kip:KipContent):KipContent{
 const adjust=(items:string[])=>items.map(item=>item
  .replace(/Wajib terdaftar dalam DTSEN Desil 1[–-]4\.?/gi,'Wajib mengunggah bukti Desil DTSEN. Desil 5–6 memerlukan verifikasi Admisi.')
  .replace(/Bukti DTSEN Desil 1[–-]4\.?/gi,'Bukti Desil DTSEN.'));
 return {...kip,syarat:adjust(kip.syarat),berkasWajib:adjust(kip.berkasWajib)};
}

export function bacaKip(value?:string|null):KipContent{
 if(!value?.trim())return DEFAULT_KIP;
 try{
  const raw=JSON.parse(value) as Partial<KipContent>&{versi?:number};
  if(![1,2].includes(raw.versi??0)||!Array.isArray(raw.syarat)||!Array.isArray(raw.manfaat))return DEFAULT_KIP;
  const list=(key:keyof KipContent)=>Array.isArray(raw[key])?(raw[key] as string[]).map(String):DEFAULT_KIP[key] as string[];
  const valueOrDefault=(key:keyof KipContent)=>typeof raw[key]==='string'?raw[key] as string:DEFAULT_KIP[key] as string;
  return selaraskanDesilKip({versi:2,judul:valueOrDefault('judul'),pengantar:valueOrDefault('pengantar'),tentang:valueOrDefault('tentang'),syarat:list('syarat'),manfaat:list('manfaat'),seleksi:list('seleksi'),alur:list('alur'),berkasWajib:list('berkasWajib'),berkasTambahan:list('berkasTambahan'),petunjukBerkas:valueOrDefault('petunjukBerkas'),jadwal:valueOrDefault('jadwal'),tautanResmi:valueOrDefault('tautanResmi'),catatan:valueOrDefault('catatan')});
 }catch{return DEFAULT_KIP}
}

export function simpanKip(value:KipContent){return JSON.stringify(value)}
