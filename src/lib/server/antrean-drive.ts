import 'server-only';
import {adminDb} from './pmb-auth';
import {jalankanAntreanKip} from './antrean-kip';
import {jalankanAntreanEmail} from './antrean-email';
import {jalankanAntreanEmailRpl} from './antrean-email-rpl';
import {rapikanBerkasCalon} from './folder-calon';
import {perbaruiDokumenKoreksi} from './dokumen-koreksi';

type Pekerjaan={pendaftaran_id:string;kunci:string;versi:number};

/** Surat KIP tidak boleh tertahan oleh kegagalan pemindahan berkas pendaftaran lain. */
export async function prosesAntreanDrive(pendaftaranId?:string){
 const db=adminDb();
 const {data,error}=await db.rpc('ambil_antrean_drive_pmb',{p_pendaftaran:pendaftaranId??null});
 if(error)throw Error('Antrean Drive belum dapat diambil.');
 const job=(data as Pekerjaan[]|null)?.[0];
 if(!job)return;
 let berhasil=false;
 try{
  try{await perbaruiDokumenKoreksi(job.pendaftaran_id)}
  finally{await rapikanBerkasCalon(job.pendaftaran_id)}
  berhasil=true;
 }
 catch{console.warn('PMB_DRIVE',JSON.stringify({kategori:'penataan_dijadwalkan_ulang',pendaftaran:job.pendaftaran_id}))}
 const hasil=await db.rpc('selesaikan_antrean_drive_pmb',{
  p_pendaftaran:job.pendaftaran_id,p_kunci:job.kunci,p_versi:job.versi,p_berhasil:berhasil,
 });
 if(hasil.error||hasil.data!==true)throw Error('Status antrean Drive belum dapat dicatat; lease akan dicoba ulang.');
}

export async function jalankanAntreanDrive(pendaftaranId?:string){
 await Promise.all([
  prosesAntreanDrive(pendaftaranId).catch(()=>console.warn('PMB_DRIVE','Pekerja tertunda.')),
  jalankanAntreanKip(pendaftaranId),jalankanAntreanEmail(pendaftaranId),jalankanAntreanEmailRpl()
 ]);
}
