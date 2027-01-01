import {NextResponse} from 'next/server';
import {adminDb,petugas} from '@/lib/server/pmb-auth';
import {pastikanFolderCalon} from '@/lib/server/folder-calon';
import {ambilDrive,unggahDrive,hapusDrive} from '@/lib/server/drive';
async function adminAktif(req:Request){
 const s=await petugas(req);
 const {data:profil}=s?await s.db.from('pengguna').select('peran').eq('id',s.user.id).single():{data:null};
 return profil?.peran==='admin';
}
export async function GET(req:Request){
 if(!await adminAktif(req))return NextResponse.json({}, {status:403});
 const {data,error}=await adminDb().rpc('rpl_antrean_drive');
 if(error)return NextResponse.json({}, {status:502});
 return NextResponse.json({ada:!!data?.length},{headers:{'Cache-Control':'no-store'}});
}
export async function POST(req:Request){
 if(!await adminAktif(req))return NextResponse.json({}, {status:403});
 const db=adminDb(),storage=db.storage.from('berkas-pmb');
 try{
  const {data,error}=await db.rpc('rpl_antrean_drive');
  if(error)throw error;
  const b=data?.[0];if(!b)return NextResponse.json({selesai:true});
  const lama=await storage.download(b.lama);
  if(lama.error||!lama.data){
   if(!b.lokasi.startsWith('drive:')||String(lama.error?.statusCode)!=='404')throw Error();
   await ambilDrive(b.lokasi.slice(6));
  }else{
   const bytes=Buffer.from(await lama.data.arrayBuffer());
   const baru=!b.lokasi.startsWith('drive:');
   const id=baru?await unggahDrive(bytes,b.nama,lama.data.type,(await pastikanFolderCalon(b.pendaftaran)).id):b.lokasi.slice(6);
   const salinan=await ambilDrive(id);
   if(!bytes.equals(Buffer.from(salinan.bytes)))throw Error();
   if(baru){
    const hasil=await db.rpc('rpl_pindah_drive',{p_id:b.id,p_lama:b.lama,p_baru:'drive:'+id,p_nama:b.nama});
    if(hasil.error)throw hasil.error;
    if(!hasil.data){await hapusDrive(id);return NextResponse.json({selesai:false})}
   }
   const hapus=await storage.remove([b.lama]);if(hapus.error)throw hapus.error;
  }
  const selesai=await db.rpc('rpl_pindah_drive',{p_id:b.id,p_lama:b.lama,p_baru:null,p_nama:b.nama});
  if(selesai.error)throw selesai.error;
  return NextResponse.json({selesai:false});
 }catch{return NextResponse.json({pesan:'Pemindahan belum selesai. Coba kembali.'},{status:502})}
}
