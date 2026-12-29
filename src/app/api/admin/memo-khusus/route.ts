import {galatPublik} from '@/lib/server/request-security';
import {periksaBerkas} from '@/lib/server/validasi-berkas';
import {bacaJson} from '@/lib/server/request-security';
import {NextResponse} from 'next/server';
import {adminDb,session} from '@/lib/server/pmb-auth';
import {pastikanFolderCalon} from '@/lib/server/folder-calon';
import {buatIdDrive,simpanPdfDriveDenganId} from '@/lib/server/drive';

export const runtime='nodejs';
export const maxDuration=60;
export async function POST(request:Request){
 const s=await session(request);
 if(!s)return NextResponse.json({pesan:'Silakan masuk kembali.'},{status:401});
 const {data:admin}=await s.db.rpc('admin_pmb');
 if(admin!==true)return NextResponse.json({pesan:'Memo khusus hanya dapat dikelola Admin.'},{status:403});
 const body=await bacaJson(request).catch(()=>null),id=body?.pendaftaran_id;
 if(typeof id!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))return NextResponse.json({pesan:'Pendaftaran tidak valid.'},{status:400});
 // Read the saved PDF through the existing admin-only RPC, never accept arbitrary Drive IDs or content.
 const {data:pdf,error}=await s.db.rpc('memo_tarif_individual',{p_id:id});
 if(error||!pdf)return NextResponse.json({pesan:'Memo biaya khusus belum tersimpan.'},{status:404});
 try{
  const db=adminDb();
  const {data:meta,error:read}=await db.rpc('memo_khusus_drive',{p_id:id});
  if(read)throw Error('Catatan memo Drive belum dapat dibaca.');
  if(meta?.tersimpan)return NextResponse.json({berhasil:true},{headers:{'Cache-Control':'no-store'}});
  let driveId=meta?.id as string|undefined;
  if(!driveId){
   const {data:reserved,error:reserve}=await db.rpc('memo_khusus_drive',{p_id:id,p_drive:await buatIdDrive()});
   if(reserve||!reserved?.id)throw Error('ID memo Drive belum dapat dicatat.');
   driveId=reserved.id;
  }
  const folder=await pastikanFolderCalon(id);
  const nama=`${folder.nomor} - MEMO KHUSUS.pdf`;
  await simpanPdfDriveDenganId(driveId!,await periksaBerkas(Buffer.from(pdf,'base64'),'application/pdf'),nama,folder.id);
  const {error:save}=await db.rpc('selesaikan_sinkron_memo_khusus',{p_id:id,p_drive:driveId,p_memo:pdf});
  if(save)throw Error('Memo sudah diunggah, tetapi status penyimpanan belum tercatat. Coba sinkronkan lagi.');
  return NextResponse.json({berhasil:true,nama},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return NextResponse.json({pesan:galatPublik('memo_drive_failed')},{status:502})}
}
