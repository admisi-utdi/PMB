import {galatPublik} from '@/lib/server/request-security';
import {bacaJson} from '@/lib/server/request-security';
import {NextResponse} from 'next/server';
import {adminDb,petugas,session} from '@/lib/server/pmb-auth';
import {ambilDrive,hapusDrive,unggahDrive} from '@/lib/server/drive';
import {pastikanFolderCalon} from '@/lib/server/folder-calon';
import {buatBuktiNim} from '@/lib/server/bukti-nim';
import {konfigurasiWhatsapp,kirimInfoNimWhatsapp,izinWhatsapp} from '@/lib/server/whatsapp-cloud';
import {biayaDaftarLunasUntukSurat} from '@/lib/server/syarat-surat-penerimaan';

export const runtime='nodejs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function beriKabarNim(db:ReturnType<typeof adminDb>,input:{id:string;nomor:string;nama:string;telepon:string;kode_prodi:string;konfigurasi_id:string;nim:string},ulang=false){
 const {data:record,error:galatBaca}=await db.from('penerbitan_nim_pmb').select('id_drive,diterbitkan_pada,wa_nim_status,wa_nim_dicoba_pada,wa_nim_galat').eq('pendaftaran_id',input.id).eq('status_nim','berlaku').single();
 if(galatBaca||!record?.id_drive)return 'PDF NIM belum tersedia; WA belum dikirim.';
 if(record.wa_nim_status==='diterima_meta')return 'WA sudah diterima Meta.';
 if(record.wa_nim_status==='mengirim'&&(!ulang||Date.now()-new Date(record.wa_nim_dicoba_pada??0).getTime()<300000))return 'WA sedang diproses.';
 if(record.wa_nim_status==='gagal'&&!ulang)return 'Pengiriman WA sebelumnya gagal. Petugas dapat mengulang dari halaman NIM.';
 const izin=await izinWhatsapp();
 if(!izin)return 'WhatsApp otomatis nonaktif atau belum dapat diperiksa. Pesan tidak dikirim.';
 // Melanjutkan PDF yang tertunda tidak boleh memicu pengiriman dari periode OFF.
 if(!ulang&&!(Date.parse(record.diterbitkan_pada)>=Date.parse(izin.diubah_pada)))return 'NIM terbit sebelum WhatsApp diaktifkan. Pesan tidak dikirim otomatis.';
 if(!konfigurasiWhatsapp().siap)return 'Konfigurasi WhatsApp belum tersedia.';
 const {data:klaim,error:galatKlaim}=await db.from('penerbitan_nim_pmb').update({wa_nim_status:'mengirim',wa_nim_dicoba_pada:new Date().toISOString(),wa_nim_galat:null}).eq('pendaftaran_id',input.id).eq('status_nim','berlaku').eq('wa_nim_status',record.wa_nim_status).or(`wa_nim_status.neq.mengirim,wa_nim_dicoba_pada.is.null,wa_nim_dicoba_pada.lt.${new Date(Date.now()-300000).toISOString()}`).select('pendaftaran_id').maybeSingle();
 if(galatKlaim||!klaim)return 'WA sedang diproses oleh permintaan lain.';
 try{
  const [{data:konfigurasi,error:galatKonfigurasi},{data:prodi,error:galatProdi},{data:awal,error:galatAwal}]=await Promise.all([
   db.from('konfigurasi_pmb').select('tahun_akademik_mulai').eq('id',input.konfigurasi_id).single(),
   db.from('program_studi').select('nama,jenjang').eq('kode',input.kode_prodi).single(),
   db.from('data_awal_pendaftaran').select('email').eq('pendaftaran_id',input.id).single(),
  ]);
  if(galatKonfigurasi||galatProdi||galatAwal||!konfigurasi||!prodi||!awal?.email)throw Error('Data templat NIM belum lengkap.');
  const tahun=Number(konfigurasi.tahun_akademik_mulai);
  if(!Number.isInteger(tahun)||tahun<2000)throw Error('Tahun akademik tidak valid.');
  const messageId=await kirimInfoNimWhatsapp({nomor:input.telepon,nama:input.nama,tahunAkademik:`${tahun}/${tahun+1}`,nomorPendaftaran:input.nomor,nim:input.nim,prodi:`${prodi.nama} - ${prodi.jenjang}`,email:awal.email},izin);
  if(!messageId){
   await db.from('penerbitan_nim_pmb').update({wa_nim_status:record.wa_nim_status,wa_nim_dicoba_pada:record.wa_nim_dicoba_pada,wa_nim_galat:record.wa_nim_galat})
    .eq('pendaftaran_id',input.id).eq('wa_nim_status','mengirim');
   return 'Izin pengiriman WhatsApp berubah atau belum dapat diperiksa. Pesan tidak dikirim.';
  }
  const {error:galatSimpan}=await db.from('penerbitan_nim_pmb').update({wa_nim_status:'diterima_meta',wa_nim_message_id:messageId,wa_nim_galat:null,wa_nim_terkirim_pada:new Date().toISOString()}).eq('pendaftaran_id',input.id).eq('wa_nim_status','mengirim');
  if(galatSimpan)return 'WA diterima Meta, tetapi status lokal belum tercatat. Hubungi admin sebelum mengirim ulang.';
  return 'WA NIM diterima Meta; status pengantaran akhir bergantung pada Meta.';
 }catch(e){const galat=e instanceof Error?e.message:'Pengiriman WA gagal.';await db.from('penerbitan_nim_pmb').update({wa_nim_status:'gagal',wa_nim_galat:galat.slice(0,500)}).eq('pendaftaran_id',input.id).eq('wa_nim_status','mengirim');return 'PDF tersimpan, tetapi WhatsApp belum terkirim. Petugas dapat mencoba lagi.'}
}

export async function POST(request:Request){
 const s=await petugas(request);if(!s)return NextResponse.json({pesan:'Hanya petugas Admisi.'},{status:403});
 if(process.env.NEXT_PUBLIC_DRIVE_UPLOAD_ENABLED!=='true')return NextResponse.json({pesan:'Penyimpanan Drive PMB belum diaktifkan.'},{status:503});
 const body=await bacaJson(request).catch(()=>null),id=body?.pendaftaran_id,catatan=String(body?.catatan??'').trim();
 if(typeof id!=='string'||!uuid.test(id)||catatan.length<10||body?.konfirmasi_pembayaran!==true)
  return NextResponse.json({pesan:'Isi catatan pemeriksaan dan konfirmasi pembayaran.'},{status:400});
 const db=adminDb();let idDrive:string|undefined;
 try{
  const {data:p}=await db.from('pendaftaran').select('id,nomor,nama,telepon,kode_prodi,konfigurasi_id,status,hasil_pembiayaan,mundur_pada').eq('id',id).single();
  if(!p||p.status!=='diterima'||p.mundur_pada)return NextResponse.json({pesan:'Calon belum diterima atau sudah mengundurkan diri.'},{status:409});
  if(!await biayaDaftarLunasUntukSurat(id))return NextResponse.json({pesan:'Biaya daftar belum dinyatakan lunas oleh Keuangan.'},{status:409});
  if(p.hasil_pembiayaan==='menunggu')return NextResponse.json({pesan:'Keputusan pembiayaan calon masih menunggu.'},{status:409});
  const {data:belumLunas,error:galatTagihan}=await db.from('tagihan').select('id').eq('aktif',true).eq('pendaftaran_id',id).eq('jenis','kuliah_pertama').eq('pembayar','calon').gt('nominal',0).neq('status','lunas').limit(1);
  if(galatTagihan)throw Error('Status pembayaran belum dapat diperiksa.');
  if(belumLunas?.length)return NextResponse.json({pesan:'Pembayaran awal belum dikonfirmasi Keuangan.'},{status:409});
  let {data:record,error:galatRecord}=await db.from('penerbitan_nim_pmb').select('nim,id_drive,diterbitkan_pada,verifikasi_token,status_nim,perlu_pdf_ulang').eq('pendaftaran_id',id).maybeSingle();
  if(galatRecord)throw Error('Riwayat NIM belum dapat diperiksa.');
  if(record?.status_nim==='dilepas')return NextResponse.json({pesan:'NIM pendaftaran ini sudah dilepas; pendaftaran telah ditutup.'},{status:409});
  if(!record){const {data:baru,error}=await db.rpc('terbitkan_nim_otomatis_pmb',{p_pendaftaran:id,p_petugas:s.user.id,p_catatan:catatan});if(error||!baru?.[0])throw Error(error?.message??'NIM belum dapat dialokasikan.');record={...baru[0],id_drive:null,status_nim:'berlaku'}}
  if(!record)throw Error('Penerbitan NIM belum tercatat.');
  if(record.id_drive&&record.perlu_pdf_ulang)return NextResponse.json({pesan:'Bukti NIM sedang diperbarui setelah koreksi Admin. Tunggu hingga revisi selesai sebelum mengirim ulang WA.'},{status:409});
  const nim=record.nim;
  if(record.id_drive)return NextResponse.json({nim,sudah:true,pesan_wa:body?.kirim_wa===true?await beriKabarNim(db,{...p,nim},true):'PDF NIM sudah tersedia.'});
  const folder=await pastikanFolderCalon(id);
  const {data:prodi}=await db.from('program_studi').select('nama').eq('kode',p.kode_prodi).single();
  const namaBerkas=`${p.nomor} - Bukti Registrasi dan NIM.pdf`;
  const bytes=await buatBuktiNim({nomor:p.nomor,nim,nama:p.nama,prodi:prodi?.nama??p.kode_prodi,tanggal:record.diterbitkan_pada,urlVerifikasi:`${process.env.NEXT_PUBLIC_SITE_URL??'https://pmb-xi.vercel.app'}/verifikasi/nim?token=${record.verifikasi_token}`});
  idDrive=await unggahDrive(bytes,namaBerkas,'application/pdf',folder.id);
  const {data:tersimpan,error:simpan}=await db.from('penerbitan_nim_pmb').update({id_drive:idDrive,nama_berkas:namaBerkas}).eq('pendaftaran_id',id).eq('status_nim','berlaku').is('id_drive',null).select('pendaftaran_id').maybeSingle();
  if(simpan||!tersimpan){await hapusDrive(idDrive).catch(()=>{});throw Error('Bukti NIM belum tercatat atau NIM telah dilepas. Coba lagi.')}
  return NextResponse.json({nim,sudah:false,pesan_wa:await beriKabarNim(db,{...p,nim})});
 }catch(e){return NextResponse.json({pesan:galatPublik('nim_issue_failed')},{status:502})}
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
 const {data:row}=await s.db.from('penerbitan_nim_pmb').select('id_drive,nama_berkas,perlu_pdf_ulang').eq('pendaftaran_id',id).eq('status_nim','berlaku').maybeSingle();
 if(row?.perlu_pdf_ulang)return NextResponse.json({pesan:'Bukti NIM sedang diperbarui setelah koreksi Admin.'},{status:409});
 if(!row?.id_drive)return NextResponse.json({pesan:'Bukti NIM belum tersedia.'},{status:404});
 try{const file=await ambilDrive(row.id_drive,true);return new Response(Buffer.from(file.bytes),{headers:{'Content-Type':'application/pdf','Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(file.nama??row.nama_berkas??'Bukti NIM PMB UTDI.pdf')}`,'Cache-Control':'private, no-store'}})}
 catch{return NextResponse.json({pesan:'Bukti NIM belum dapat diunduh.'},{status:502})}
}

export async function PUT(request:Request){
 const s=await petugas(request);if(!s)return NextResponse.json({pesan:'Hanya petugas Admisi.'},{status:403});
 const id=new URL(request.url).searchParams.get('pendaftaran_id');
 if(!id||!uuid.test(id))return NextResponse.json({pesan:'Pendaftaran tidak valid.'},{status:400});
 if(!await biayaDaftarLunasUntukSurat(id))return NextResponse.json({pesan:'Biaya daftar belum dinyatakan lunas oleh Keuangan.'},{status:409});
 const {data,error}=await adminDb().rpc('saran_nim_pmb',{p_pendaftaran:id});
 return error?NextResponse.json({pesan:error.code==='P0001'?error.message:galatPublik('nim_suggestion_failed')},{status:409}):NextResponse.json({nim:data});
}
