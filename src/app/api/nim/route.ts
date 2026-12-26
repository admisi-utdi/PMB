import {NextResponse} from 'next/server';
import {adminDb,petugas,session} from '@/lib/server/pmb-auth';
import {ambilDrive,hapusDrive,unggahDrive} from '@/lib/server/drive';
import {pastikanFolderCalon} from '@/lib/server/folder-calon';
import {buatBuktiNim} from '@/lib/server/bukti-nim';

export const runtime='nodejs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request:Request){
 const s=await petugas(request);if(!s)return NextResponse.json({pesan:'Hanya petugas Admisi.'},{status:403});
 if(process.env.NEXT_PUBLIC_DRIVE_UPLOAD_ENABLED!=='true')return NextResponse.json({pesan:'Penyimpanan Drive PMB belum diaktifkan.'},{status:503});
 const body=await request.json().catch(()=>null),id=body?.pendaftaran_id,nim=String(body?.nim??'').trim().toUpperCase(),catatan=String(body?.catatan??'').trim();
 if(typeof id!=='string'||!uuid.test(id)||!/^\w{5,20}$/.test(nim)||!/^[A-Z0-9]{5,20}$/.test(nim)||catatan.length<10||body?.konfirmasi_pembayaran!==true)
  return NextResponse.json({pesan:'Isi NIM, catatan pemeriksaan, dan konfirmasi pembayaran.'},{status:400});
 const db=adminDb();let idDrive:string|undefined;
 try{
  const {data:p}=await db.from('pendaftaran').select('id,nomor,nama,kode_prodi,status,hasil_pembiayaan').eq('id',id).single();
  if(!p||p.status!=='diterima')return NextResponse.json({pesan:'Calon belum dinyatakan diterima.'},{status:409});
  if(p.hasil_pembiayaan==='menunggu')return NextResponse.json({pesan:'Keputusan pembiayaan calon masih menunggu.'},{status:409});
  const {data:belumLunas,error:galatTagihan}=await db.from('tagihan').select('id').eq('pendaftaran_id',id).eq('jenis','kuliah_pertama').eq('pembayar','calon').gt('nominal',0).neq('status','lunas').limit(1);
  if(galatTagihan)throw Error('Status pembayaran belum dapat diperiksa.');
  if(belumLunas?.length)return NextResponse.json({pesan:'Pembayaran awal belum dikonfirmasi Keuangan.'},{status:409});
  let {data:record}=await db.from('penerbitan_nim_pmb').select('nim,id_drive,diterbitkan_pada').eq('pendaftaran_id',id).maybeSingle();
  if(record&&record.nim!==nim)return NextResponse.json({pesan:'NIM sudah ditetapkan. Koreksi memerlukan prosedur khusus.'},{status:409});
  if(!record){const {data:baru,error}=await db.from('penerbitan_nim_pmb').insert({pendaftaran_id:id,nim,petugas_id:s.user.id,catatan_pemeriksaan:catatan}).select('nim,id_drive,diterbitkan_pada').single();if(error||!baru)throw Error('NIM sudah dipakai atau tidak dapat dicatat.');record=baru}
  if(record.id_drive)return NextResponse.json({nim,sudah:true});
  const folder=await pastikanFolderCalon(id);
  const {data:prodi}=await db.from('program_studi').select('nama').eq('kode',p.kode_prodi).single();
  const namaBerkas=`${p.nomor} - Bukti Registrasi dan NIM.pdf`;
  const bytes=await buatBuktiNim({nomor:p.nomor,nim,nama:p.nama,prodi:prodi?.nama??p.kode_prodi,tanggal:record.diterbitkan_pada});
  idDrive=await unggahDrive(bytes,namaBerkas,'application/pdf',folder.id);
  const {error:simpan}=await db.from('penerbitan_nim_pmb').update({id_drive:idDrive,nama_berkas:namaBerkas}).eq('pendaftaran_id',id).is('id_drive',null);
  if(simpan){await hapusDrive(idDrive).catch(()=>{});throw Error('Bukti NIM belum tercatat. Coba lagi.')}
  return NextResponse.json({nim,sudah:false});
 }catch(e){return NextResponse.json({pesan:e instanceof Error?e.message:'NIM belum dapat diterbitkan.'},{status:502})}
}

export async function GET(request:Request){
 const s=await session(request);if(!s)return NextResponse.json({pesan:'Silakan masuk kembali.'},{status:401});
 const id=new URL(request.url).searchParams.get('pendaftaran_id');if(!id||!uuid.test(id))return NextResponse.json({pesan:'Pendaftaran tidak valid.'},{status:400});
 const {data:akses}=await s.db.from('pengguna').select('peran,aktif').eq('id',s.user.id).single();
 if(!akses?.aktif)return NextResponse.json({pesan:'Akun tidak aktif.'},{status:403});
 if(akses.peran==='calon'){
  const {data:status,error}=await s.db.rpc('status_nim_pmb',{p_pendaftaran:id});
  if(error||!status?.[0]?.aktif)return NextResponse.json({pesan:'Lengkapi data registrasi dan aktifkan NIM dahulu.'},{status:403});
 }else if(!['admin','operator'].includes(akses.peran))return NextResponse.json({pesan:'Akses ditolak.'},{status:403});
 const {data:row}=await s.db.from('penerbitan_nim_pmb').select('id_drive,nama_berkas').eq('pendaftaran_id',id).maybeSingle();
 if(!row?.id_drive)return NextResponse.json({pesan:'Bukti NIM belum tersedia.'},{status:404});
 try{const file=await ambilDrive(row.id_drive);return new Response(Buffer.from(file.bytes),{headers:{'Content-Type':'application/pdf','Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(row.nama_berkas??'Bukti NIM PMB UTDI.pdf')}`,'Cache-Control':'private, no-store'}})}
 catch{return NextResponse.json({pesan:'Bukti NIM belum dapat diunduh.'},{status:502})}
}
