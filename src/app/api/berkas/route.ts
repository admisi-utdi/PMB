import {kuotaUnggah,galatPublik,gagalAman} from '@/lib/server/request-security';
import {periksaBerkas} from '@/lib/server/validasi-berkas';
import {bacaForm} from '@/lib/server/request-security';
import {NextResponse} from 'next/server';
import {adminDb,session} from '@/lib/server/pmb-auth';
import {ambilDrive,hapusDrive,unggahDrive} from '@/lib/server/drive';
import {headerCalonPendaftaran} from '@/lib/pendaftaran-admin';

import {tujuanUnggahRegistrasi} from '@/lib/server/folder-calon';

export const runtime='nodejs';
const types:Record<string,string>={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'};
function cocokIsi(bytes:Uint8Array,mime:string){return mime==='application/pdf'?Buffer.from(bytes.subarray(0,5)).toString()==='%PDF-':mime==='image/jpeg'?bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff:mime==='image/png'?Buffer.from(bytes.subarray(0,8)).equals(Buffer.from([137,80,78,71,13,10,26,10])):false}

export async function POST(request:Request){
 const s=await session(request);if(!s)return NextResponse.json({pesan:'Silakan masuk kembali.'},{status:401});
 const {data:pengguna}=await s.db.from('pengguna').select('peran,aktif').eq('id',s.user.id).single();
 if(pengguna?.peran!=='calon'||!pengguna.aktif)return NextResponse.json({pesan:'Hanya calon mahasiswa yang dapat mengunggah berkas.'},{status:403});
 let fileId:string|undefined;
 try{
  const form=await bacaForm(request);const file=form.get('berkas');const jenis=form.get('jenis');
  if(!(file instanceof File)||typeof jenis!=='string'||!/^[a-z][a-z0-9_]{1,49}$/.test(jenis)||!types[file.type]||file.size<1||file.size>6291456)
   return NextResponse.json({pesan:'Jenis, format, atau ukuran berkas tidak sesuai.'},{status:400});
  const khususKip=jenis.startsWith('kip_pasca_');
  const suratKip=['surat_kip_tidak_mundur','surat_kip_mahasiswa','surat_kip_orang_tua'].includes(jenis);
  const id=form.get('pendaftaran_id');
  if((khususKip||suratKip)&&!id)return NextResponse.json({pesan:'Pilih pendaftaran untuk unggahan KIP.'},{status:400});
  if((khususKip||suratKip)&&file.type!=='application/pdf')return NextResponse.json({pesan:'Berkas KIP harus berupa PDF.'},{status:400});
  if(suratKip){
   const {data,error}=await s.db.rpc('data_dokumen_pernyataan_kip_pmb',{p_id:id,p_tahun:null});
   if(error||!Array.isArray(data)||data.length!==1)return NextResponse.json({pesan:'Surat KIP belum dapat diunggah sebelum NIM terbit.'},{status:403});
  }
  await kuotaUnggah(s.user.id,file.size);
  let bytes:Uint8Array;
  try{
   bytes=await periksaBerkas(new Uint8Array(await file.arrayBuffer()),file.type);
   if(!cocokIsi(bytes,file.type))throw Error('Isi berkas tidak cocok.');
  }catch{
   return NextResponse.json({pesan:khususKip?'Gunakan PDF yang valid tanpa kata sandi, skrip, atau lampiran.':'Dokumen tidak dapat diproses. Gunakan PDF tanpa skrip/lampiran atau gambar JPG/PNG yang valid.'},{status:400});
  }
  const tujuan=id?await tujuanUnggahRegistrasi(id,s.user.id,jenis,types[file.type]):null;
  if(process.env.NEXT_PUBLIC_DRIVE_UPLOAD_ENABLED!=='true'){
   const lokasi=`${s.user.id}/${jenis}/${crypto.randomUUID()}.${types[file.type]}`;
   const {error}=await adminDb().storage.from('berkas-pmb').upload(lokasi,bytes,{contentType:file.type,upsert:false});
   if(error)throw Error('Penyimpanan berkas gagal.');
   return NextResponse.json({lokasi,nama:file.name},{headers:{'Cache-Control':'no-store'}});
  }
  fileId=await unggahDrive(bytes,tujuan?.nama??`${s.user.id}_${jenis}_${crypto.randomUUID()}.${types[file.type]}`,file.type,tujuan?.parent);
  const lokasi=`${s.user.id}/drive/${fileId}`;
  const {error}=await adminDb().from('unggahan_drive_pmb').insert({pengguna_id:s.user.id,lokasi_berkas:lokasi,id_drive:fileId,jenis,mime:file.type,nama_asli:file.name.slice(0,180)});
  if(error)throw Error('Catatan unggahan tidak dapat disimpan.');
  return NextResponse.json({lokasi,nama:file.name},{headers:{'Cache-Control':'no-store'}});
 }catch(error){if(fileId)await hapusDrive(fileId).catch(()=>{});return gagalAman(error,'upload_failed')}
}

export async function GET(request:Request){
 const s=await session(request);if(!s)return NextResponse.json({pesan:'Silakan masuk kembali.'},{status:401});
 const id=new URL(request.url).searchParams.get('id');if(!id)return NextResponse.json({pesan:'ID berkas diperlukan.'},{status:400});
 const {data,error}=await s.db.from('berkas_pendaftaran').select('id,lokasi_berkas,nama_asli').eq('id',id).single();
 if(error||!data)return NextResponse.json({pesan:'Berkas tidak ditemukan.'},{status:404});
 try{
  if(!data.lokasi_berkas.includes('/drive/'))return NextResponse.json({pesan:'Berkas lama memakai penyimpanan sebelumnya.'},{status:409});
  const fileId=data.lokasi_berkas.split('/drive/')[1];const result=await ambilDrive(fileId,true);
  return new Response(Buffer.from(result.bytes),{headers:{'Content-Type':result.mime,'Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(result.nama??data.nama_asli)}`,'Cache-Control':'private, no-store'}});
 }catch{return NextResponse.json({pesan:'Berkas belum dapat diunduh.'},{status:502})}
}

export async function DELETE(request:Request){
 const s=await session(request);if(!s)return NextResponse.json({pesan:'Silakan masuk kembali.'},{status:401});
 const target=request.headers.get(headerCalonPendaftaran);
 if(target){
  const {data:pengguna}=await s.db.from('pengguna').select('peran,aktif').eq('id',s.user.id).maybeSingle();
  if(pengguna?.peran!=='admin'||!pengguna.aktif)return NextResponse.json({pesan:'Anda tidak memiliki akses untuk membatalkan unggahan.'},{status:403});
 }
 const pemilik=target??s.user.id;
 const lokasi=new URL(request.url).searchParams.get('lokasi');
 if(!lokasi?.startsWith(`${pemilik}/drive/`))return NextResponse.json({pesan:'Lokasi tidak valid.'},{status:400});
 const db=adminDb();
 const unggahan=db.from('unggahan_drive_pmb').delete().eq('pengguna_id',pemilik).eq('lokasi_berkas',lokasi).is('pendaftaran_id',null);
 const {data}=await (target?unggahan.eq('pengunggah_admin_id',s.user.id):unggahan.is('pengunggah_admin_id',null)).select('id_drive').maybeSingle();
 if(!data)return NextResponse.json({pesan:'Berkas tidak dapat dibatalkan.'},{status:409});
 try{await hapusDrive(data.id_drive)}catch{return NextResponse.json({pesan:'Berkas lepas dari pendaftaran, tetapi penghapusan dari Drive tertunda.'},{status:502})}
 return NextResponse.json({berhasil:true});
}
