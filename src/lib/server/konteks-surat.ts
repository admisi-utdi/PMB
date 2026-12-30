import 'server-only';
import type {adminDb} from './pmb-auth';

type Pendaftar={
 id:string;nomor:string;nama:string;kode_prodi:string;konfigurasi_id:string;gelombang_id:string|null;
 cara_kuliah:string;hasil_pembiayaan:string;
 rincian_biaya?:{kelompok?:string;kelas?:string;jalur?:string;individual?:unknown;pembayar?:string;verifikasi_tarif_kip?:string};
};

// Baik surat baru maupun revisi menggunakan versi PMB milik calon, termasuk
// jika gelombang sudah ditutup atau tahun akademik itu sudah diarsipkan.
export async function konteksSurat(db:ReturnType<typeof adminDb>,p:Pendaftar){
 const [program,periode,gelombang,awal]=await Promise.all([
  db.from('program_studi').select('nama,jenjang,nama_fakultas').eq('kode',p.kode_prodi).single(),
  db.from('konfigurasi_pmb').select('tahun_akademik_mulai,semester_masuk').eq('id',p.konfigurasi_id).single(),
  p.gelombang_id?db.from('gelombang_pmb').select('nama').eq('id',p.gelombang_id).eq('konfigurasi_id',p.konfigurasi_id).single():null,
  db.from('data_awal_pendaftaran').select('jalur_masuk').eq('pendaftaran_id',p.id).maybeSingle(),
 ]);
 if(!program.data?.nama||!periode.data||gelombang?.error||awal.error)throw Error('Profil akademik calon belum dapat dibaca.');
 const r=p.rincian_biaya;
 return {
  nomor:p.nomor,nama:p.nama,prodi:program.data.nama,jenjang:program.data.jenjang,fakultas:program.data.nama_fakultas,
  tahun:periode.data.tahun_akademik_mulai,semester:periode.data.semester_masuk,gelombang:gelombang?.data?.nama,
  kelas:r?.kelas,cara:p.cara_kuliah,jalur:(r?.jalur??awal.data?.jalur_masuk)==='rpl'?'RPL':'Non-RPL',
  kip:p.hasil_pembiayaan==='lolos'&&r?.kelompok==='kip',tarifKip:r?.verifikasi_tarif_kip,
  individual:!!r?.individual,mitra:r?.pembayar==='mitra'||r?.pembayar==='program',
 };
}
