import {NextResponse} from 'next/server';
import {adminDb,session} from '@/lib/server/pmb-auth';
import {ambilDrive} from '@/lib/server/drive';

export const runtime='nodejs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request:Request){
 const s=await session(request);
 if(!s)return NextResponse.json({pesan:'Silakan masuk kembali.'},{status:401});
 const id=new URL(request.url).searchParams.get('id');
 if(!id||!uuid.test(id))return NextResponse.json({pesan:'Surat tidak valid.'},{status:400});
 const {data:surat,error}=await s.db.from('dokumen_pernyataan_kip_pmb')
  .select('id,lokasi_berkas,nama_asli').eq('id',id).maybeSingle();
 if(error||!surat)return NextResponse.json({pesan:'Surat tidak ditemukan atau akses ditolak.'},{status:404});
 try{
  let bytes:Uint8Array;
  if(surat.lokasi_berkas.includes('/drive/')){
   const {data:unggahan,error:galat}=await adminDb().from('unggahan_drive_pmb')
    .select('id_drive').eq('lokasi_berkas',surat.lokasi_berkas).maybeSingle();
   if(galat||!unggahan)throw Error('Berkas Drive tidak ditemukan');
   bytes=(await ambilDrive(unggahan.id_drive,true)).bytes;
  }else{
   const {data,error:galat}=await adminDb().storage.from('berkas-pmb').download(surat.lokasi_berkas);
   if(galat||!data)throw Error('Berkas tidak ditemukan');
   bytes=new Uint8Array(await data.arrayBuffer());
  }
  return new Response(Buffer.from(bytes),{headers:{'Content-Type':'application/pdf',
   'Content-Disposition':`inline; filename*=UTF-8''${encodeURIComponent(surat.nama_asli)}`,
   'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
 }catch{return NextResponse.json({pesan:'PDF belum dapat dibuka.'},{status:502})}
}
