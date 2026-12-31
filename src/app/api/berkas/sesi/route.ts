import {kuotaUnggah,galatPublik,gagalAman} from '@/lib/server/request-security';
import {periksaBerkas} from '@/lib/server/validasi-berkas';
import {bacaJson,bacaBytes} from '@/lib/server/request-security';
import {NextResponse} from 'next/server';
import {adminDb,session} from '@/lib/server/pmb-auth';
import {ambilDrive,gantiIsiDrive,hapusDrive,mulaiUnggahDrive,unggahPotonganDrive} from '@/lib/server/drive';
import {headerCalonPendaftaran} from '@/lib/pendaftaran-admin';
import {calonPendaftaranAdmin} from '@/lib/server/pendaftaran-admin';

import {tujuanUnggahRegistrasi} from '@/lib/server/folder-calon';

export const runtime='nodejs';
const jenisValid=/^[a-z][a-z0-9_]{1,49}$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const extension:Record<string,string>={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'};
function cocokIsi(bytes:Uint8Array,mime:string){return mime==='application/pdf'?Buffer.from(bytes.subarray(0,5)).toString()==='%PDF-':mime==='image/jpeg'?bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff:mime==='image/png'?Buffer.from(bytes.subarray(0,8)).equals(Buffer.from([137,80,78,71,13,10,26,10])):false}

export async function POST(request:Request){
 const s=await session(request);if(!s)return NextResponse.json({pesan:'Silakan masuk kembali.'},{status:401});
 const target=request.headers.get(headerCalonPendaftaran);
 const {data:pengguna}=await s.db.from('pengguna').select('peran,aktif').eq('id',s.user.id).single();
 if(target?(pengguna?.peran!=='admin'||!pengguna.aktif):(pengguna?.peran!=='calon'||!pengguna.aktif))return NextResponse.json({pesan:'Anda tidak memiliki akses unggah.'},{status:403});
 const data=await bacaJson(request).catch(()=>null);
 if(!data||typeof data.jenis!=='string'||!jenisValid.test(data.jenis)||!extension[data.mime]||!Number.isInteger(data.ukuran)||data.ukuran<1||data.ukuran>6291456||typeof data.nama!=='string'||data.nama.length<3||data.nama.length>180)
  return NextResponse.json({pesan:'Metadata berkas tidak valid.'},{status:400});
 const suratKip=['surat_kip_tidak_mundur','surat_kip_mahasiswa','surat_kip_orang_tua'].includes(data.jenis);
 if(data.jenis.startsWith('kip_pasca_')||suratKip){
  if(!data.pendaftaran_id)return NextResponse.json({pesan:'Pilih pendaftaran untuk unggahan KIP.'},{status:400});
  if(data.mime!=='application/pdf')return NextResponse.json({pesan:'Berkas KIP harus berupa PDF.'},{status:400});
 }
 if(suratKip){
  const {data:surat,error}=await s.db.rpc('data_dokumen_pernyataan_kip_pmb',{p_id:data.pendaftaran_id,p_tahun:null});
  if(error||!Array.isArray(surat)||surat.length!==1)return NextResponse.json({pesan:'Surat KIP belum dapat diunggah sebelum NIM terbit.'},{status:403});
 }
 try{
  const db=adminDb();
  if(target&&!await calonPendaftaranAdmin(db,target))return NextResponse.json({pesan:'Akun calon belum siap untuk unggah berkas.'},{status:409});
  const pemilik=target??s.user.id;
  await kuotaUnggah(s.user.id,data.ukuran);
  const id=crypto.randomUUID();
  const tujuan=data.pendaftaran_id?await tujuanUnggahRegistrasi(data.pendaftaran_id,pemilik,data.jenis,extension[data.mime]):null;
  const url=await mulaiUnggahDrive(tujuan?.nama??`${pemilik}_${data.jenis}_${id}.${extension[data.mime]}`,data.mime,data.ukuran,tujuan?.parent);
  const {error}=await db.from('sesi_unggah_drive_pmb').insert({id,pengguna_id:pemilik,pengunggah_admin_id:target?s.user.id:null,jenis:data.jenis,mime:data.mime,nama_asli:data.nama,ukuran:data.ukuran,url_sesi:url});
  if(error)throw Error('Sesi unggah tidak dapat dicatat.');
  return NextResponse.json({id,ukuranPotongan:1048576},{headers:{'Cache-Control':'no-store'}});
 }catch(e){return gagalAman(e,'upload_session_failed')}
}

export async function PUT(request:Request){
 const s=await session(request);if(!s)return NextResponse.json({pesan:'Silakan masuk kembali.'},{status:401});
 const id=new URL(request.url).searchParams.get('id'),offset=Number(request.headers.get('x-upload-offset'));
 if(!id||!uuid.test(id)||!Number.isInteger(offset)||offset<0)return NextResponse.json({pesan:'Sesi atau posisi unggah tidak valid.'},{status:400});
 const target=request.headers.get(headerCalonPendaftaran);
 if(target){
  const {data:pengguna}=await s.db.from('pengguna').select('peran,aktif').eq('id',s.user.id).maybeSingle();
  if(pengguna?.peran!=='admin'||!pengguna.aktif)return NextResponse.json({pesan:'Anda tidak memiliki akses unggah.'},{status:403});
 }
 const db=adminDb();
 const unggahan=db.from('sesi_unggah_drive_pmb').select('*').eq('id',id).eq('pengguna_id',target??s.user.id);
 const {data:row}=await (target?unggahan.eq('pengunggah_admin_id',s.user.id):unggahan.is('pengunggah_admin_id',null)).single();
 if(!row||Date.now()-new Date(row.dibuat_pada).getTime()>24*3600_000)return NextResponse.json({pesan:'Sesi unggah tidak ditemukan atau kedaluwarsa.'},{status:404});
 const khususKip=row.jenis.startsWith('kip_pasca_')||row.jenis.startsWith('surat_kip_');
 if(khususKip&&row.mime!=='application/pdf')return NextResponse.json({pesan:'Berkas Khusus KIP harus berupa PDF.'},{status:400});
 if(row.offset_terkirim!==offset)return NextResponse.json({pesan:'Posisi unggah berbeda. Ulangi unggahan dari awal.'},{status:409});
 const bytes=new Uint8Array(await bacaBytes(request,1048576));
 if(!bytes.length||bytes.length>1048576||offset+bytes.length>row.ukuran||offset===0&&!cocokIsi(bytes,row.mime))return NextResponse.json({pesan:'Isi potongan berkas tidak valid.'},{status:400});
 if(offset+bytes.length<row.ukuran&&bytes.length%262144!==0)return NextResponse.json({pesan:'Ukuran potongan belum sesuai.'},{status:400});
 try{
  const result=await unggahPotonganDrive(row.url_sesi,bytes,offset,row.ukuran,row.mime);
  if(!result.selesai){await db.from('sesi_unggah_drive_pmb').update({offset_terkirim:result.berikutnya}).eq('id',id).eq('offset_terkirim',offset);return NextResponse.json({selesai:false,berikutnya:result.berikutnya})}
  try{
   const file=await ambilDrive(result.id);
   const clean=await periksaBerkas(file.bytes,row.mime);
   await gantiIsiDrive(result.id,clean,row.mime);
  }catch{await hapusDrive(result.id).catch(()=>{});await db.from('sesi_unggah_drive_pmb').delete().eq('id',id);return NextResponse.json({pesan:khususKip?'Gunakan PDF yang valid tanpa kata sandi, skrip, atau lampiran.':'Dokumen tidak dapat diproses. Gunakan PDF tanpa skrip/lampiran atau gambar JPG/PNG yang valid.'},{status:400})}
  const lokasi=`${row.pengguna_id}/drive/${result.id}`;
  const {error}=await db.from('unggahan_drive_pmb').insert({pengguna_id:row.pengguna_id,pengunggah_admin_id:row.pengunggah_admin_id,lokasi_berkas:lokasi,id_drive:result.id,jenis:row.jenis,mime:row.mime,nama_asli:row.nama_asli});
  if(error){await hapusDrive(result.id).catch(()=>{});throw Error('Berkas terunggah, tetapi catatannya gagal disimpan.')}
  await db.from('sesi_unggah_drive_pmb').delete().eq('id',id);
  return NextResponse.json({selesai:true,lokasi,nama:row.nama_asli});
 }catch(e){return gagalAman(e,'upload_chunk_failed')}
}
