import 'server-only';
import {adminDb} from './pmb-auth';
import {kirimPesanNotifikasi,type PesanNotifikasi} from './email-notifikasi';

type Tugas={id:string;kunci:string}&(PesanNotifikasi|{jenis:'lewati'});
type Hasil='terkirim'|'lewati'|'gagal'|'cek_smtp';

async function kirim(tugas:Tugas):Promise<Hasil>{
 if(tugas.jenis==='lewati')return 'lewati';
 try{
  await kirimPesanNotifikasi(tugas);
  return 'terkirim';
 }catch(error){
  // SMTP terputus sesudah DATA bisa berarti pesan telah diterima server.
  const smtp=error as {command?:string;responseCode?:number}|null;
  const hasil=smtp?.command==='DATA'&&!smtp.responseCode?'cek_smtp':'gagal';
  console.warn('PMB_EMAIL',tugas.id,hasil);
  return hasil;
 }
}

// Pemicu langsung dan jadwal berkala memakai kunci tugas yang sama. Tidak ada
// alamat penerima atau isi pesan yang berasal dari badan permintaan browser.
export async function jalankanAntreanEmail(pendaftaranId?:string){
 try{
  const db=adminDb();
  // Satu pekerjaan per permintaan pengguna. Pekerja terjadwal juga menangani lonjakan.
  for(let i=0;i<(pendaftaranId?1:4);i++){
   const {data,error}=await db.rpc('ambil_email_calon_pmb',{p_id:pendaftaranId??null});
   if(error)throw error;
   const tugas=data as Tugas|null;
   if(!tugas)return;
   const hasil=await kirim(tugas);
   for(let n=0;n<3;n++){
    const ack=await db.rpc('selesaikan_email_calon_pmb',{p_id:tugas.id,p_kunci:tugas.kunci,p_hasil:hasil});
    if(!ack.error&&ack.data===true)break;
    if(n===2)throw Error('Status email belum tercatat.');
   }
  }
 }catch{console.warn('PMB_EMAIL','Antrean tertunda.')}
}
