import 'server-only';
import {adminDb} from './pmb-auth';
import {kirimPesanKip} from './email-daftar-kip';
import {pindahKeSampahDrive} from './drive';

type Tugas={id:string;kunci:string}&(
 ({aksi:'email'}&Parameters<typeof kirimPesanKip>[0])|{aksi:'drive'|'storage';file:string}|{aksi:'lewati'}
);

// Payload hanya berasal dari tugas yang dibuat saat transaksi berhasil.
export async function jalankanAntreanKip(pendaftaranId?:string){
 try{
  const db=adminDb();
  const {data,error}=await db.rpc('ambil_tugas_kip_pmb',{p_id:pendaftaranId??null});
  if(error)throw error;
  const tugas=data as Tugas|null;
  if(!tugas)return;
  let ok=false;
  try{
   switch(tugas.aksi){
    case 'email':await kirimPesanKip(tugas);break;
    case 'drive':await pindahKeSampahDrive(tugas.file);break;
    case 'storage':{
     const hasil=await db.storage.from('berkas-pmb').remove([tugas.file]);
     if(hasil.error)throw hasil.error;
     break;
    }
    case 'lewati':break;
    default:throw Error('Tugas tidak dikenal.');
   }
   ok=true;
  }catch{console.warn('PMB_KIP','Tugas akan dicoba ulang',tugas.aksi,tugas.id)}
  const hasil=await db.rpc('selesaikan_tugas_kip_pmb',{p_id:tugas.id,p_kunci:tugas.kunci,p_berhasil:ok});
  if(hasil.error||!hasil.data)throw Error('Status tugas belum tersimpan.');
 }catch{console.warn('PMB_KIP','Pekerja tertunda.')}
}
