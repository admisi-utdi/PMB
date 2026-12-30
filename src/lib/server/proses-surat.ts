import 'server-only';
import {adminDb} from './pmb-auth';
import {buatIdDrive,gantiIsiDrive,hapusDrive,pindahDanNamaiDrive,simpanPdfDriveDenganId,unggahDrive} from './drive';
import {buatSuratPenerimaan} from './surat-penerimaan';
import {kirimEmailPenerimaan} from './email-penerimaan';
import {pastikanFolderCalon,rapikanBerkasCalon} from './folder-calon';
import {biayaDaftarLunasUntukSurat} from './syarat-surat-penerimaan';

type ModeKirim='manual'|'otomatis_kip'|'konfirmasi_belum_terkirim';
export async function prosesSuratPenerimaan(id:string,perbaruiPdf=false,mode:ModeKirim='manual'){
 const db=adminDb();
 const dariAntreanKip=mode==='otomatis_kip';
 const {data:p,error}=await db.from('pendaftaran').select('id,nomor,nama,kode_prodi,status,diterima_pada,paket_biaya_id,mundur_pada,hasil_pembiayaan,rincian_biaya,pengguna_id').eq('id',id).single();
 const kip=p?.hasil_pembiayaan==='lolos'&&p.rincian_biaya?.kelompok==='kip';
 if(dariAntreanKip&&!error&&(!kip||p?.status!=='diterima'||p.mundur_pada))return {dilewati:true};
 if(error||!p||p.status!=='diterima'||p.mundur_pada)throw Error('Pendaftaran belum diterima atau sudah mengundurkan diri.');
 if(!await biayaDaftarLunasUntukSurat(id))throw Error('Surat penerimaan menunggu pelunasan biaya daftar yang dikonfirmasi Keuangan UTDI.');
 const {data:awal}=await db.from('data_awal_pendaftaran').select('email,jalur_masuk').eq('pendaftaran_id',id).single();
 if(!awal?.email)throw Error('Alamat email calon tidak tersedia.');
 const [{data:surat},{data:program},{data:tagihan}]=await Promise.all([
  db.from('surat_penerimaan_pmb').select('*').eq('pendaftaran_id',id).single(),
  db.from('program_studi').select('nama,jenjang').eq('kode',p.kode_prodi).single(),
  db.from('tagihan').select('nominal,jatuh_tempo').eq('aktif',true).eq('pendaftaran_id',id).eq('jenis','kuliah_pertama').order('jatuh_tempo',{ascending:true}).limit(1).maybeSingle()
 ]);
 let catatan=surat;
 if(!catatan){const {data:baru,error:buat}=await db.from('surat_penerimaan_pmb').upsert({pendaftaran_id:id},{onConflict:'pendaftaran_id'}).select('*').single();if(buat||!baru)throw Error('Antrean surat belum tersedia. Jalankan migrasi surat penerimaan.');catatan=baru}
 if(!catatan.verifikasi_token)throw Error('Token validasi surat belum tersedia. Jalankan migrasi verifikasi surat.');
 if(dariAntreanKip&&(!catatan.otomatis_kip||(!perbaruiPdf&&catatan.email_terkirim_pada)))return {dilewati:true};
 if(kip&&!program?.nama)throw Error('Program studi KIP belum dapat dibaca.');
 const prodi=kip?[program?.jenjang,program?.nama].filter(Boolean).join(' '):program?.nama??p.kode_prodi;
 const folder=kip?await pastikanFolderCalon(id):await rapikanBerkasCalon(id);
 if(catatan.id_drive&&Number(catatan.revisi_diminta??0)<=Number(catatan.revisi_terbit??0))await pindahDanNamaiDrive(catatan.id_drive,catatan.nama_berkas??`${p.nomor} - Surat Pemberitahuan Diterima.pdf`,folder.id);
 const buatPdf=()=>buatSuratPenerimaan({nomor:p.nomor,nama:p.nama,prodi,kip,jalur:kip?'KIP Kuliah':awal.jalur_masuk==='rpl'?'RPL':p.paket_biaya_id?'Paket khusus':'Reguler',diterima:p.diterima_pada??new Date().toISOString(),tagihan:Number(tagihan?.nominal??0),tempo:tagihan?.jatuh_tempo??null,urlVerifikasi:`${process.env.NEXT_PUBLIC_SITE_URL??'https://pmb-xi.vercel.app'}/verifikasi/surat?token=${catatan.verifikasi_token}`});
 if(Number(catatan.revisi_diminta??0)>Number(catatan.revisi_terbit??0)){
  const revisi=Number(catatan.revisi_diminta),namaBerkas=`${p.nomor} - Surat Pemberitahuan Diterima - Revisi ${revisi}.pdf`;
  const baru=await unggahDrive(await buatPdf(),namaBerkas,'application/pdf',folder.id);
  const {data:diterbitkan,error:terbit}=await db.from('surat_penerimaan_pmb').update({id_drive:baru,nama_berkas:namaBerkas,versi_pdf:2,revisi_terbit:revisi}).eq('pendaftaran_id',id).eq('verifikasi_token',catatan.verifikasi_token).eq('revisi_diminta',revisi).eq('revisi_terbit',Number(catatan.revisi_terbit??0)).select('pendaftaran_id').maybeSingle();
  if(terbit||!diterbitkan)throw Error('Data surat berubah ketika diterbitkan ulang; antrean akan memeriksa revisi terbaru.');
  catatan={...catatan,id_drive:baru,nama_berkas:namaBerkas,revisi_terbit:revisi,versi_pdf:2};
  if(catatan.email_terkirim_pada)return {sudah:true,pdfDiperbarui:true};
 }
 if(catatan.id_drive&&(perbaruiPdf||Number(catatan.versi_pdf??1)<2)){
  await gantiIsiDrive(catatan.id_drive,await buatPdf(),'application/pdf');
  const {error:perbarui}=await db.from('surat_penerimaan_pmb').update({versi_pdf:2,revisi_terbit:Number(catatan.revisi_diminta??0)}).eq('pendaftaran_id',id).eq('revisi_diminta',Number(catatan.revisi_diminta??0));
  if(perbarui)throw Error('PDF diperbarui, tetapi versi surat belum tercatat.');
 }
 if(catatan.email_terkirim_pada)return {sudah:true,pdfDiperbarui:!!catatan.id_drive&&(perbaruiPdf||Number(catatan.versi_pdf??1)<2)};
 // SMTP mungkin sudah menerima pesan saat koneksi ke DB terputus. Jangan kirim ulang
 // otomatis sampai petugas memeriksa email terkirim melalui detail pendaftaran.
 if(kip&&catatan.galat_pengiriman==='cek_smtp_kip'){
  if(dariAntreanKip)return {dilewati:true};
  if(mode!=='konfirmasi_belum_terkirim')throw Error('Pastikan email belum terkirim sebelum mengulangi pengiriman.');
 }
 const batas=new Date(Date.now()-5*60_000).toISOString(),percobaan=new Date().toISOString();
 const {data:klaim,error:klaimError}=await db.from('surat_penerimaan_pmb').update({dicoba_pada:percobaan})
  .eq('pendaftaran_id',id).eq('verifikasi_token',catatan.verifikasi_token).is('email_terkirim_pada',null)
  .or(`dicoba_pada.is.null,dicoba_pada.lt.${batas}`).select('pendaftaran_id').maybeSingle();
 if(klaimError||!klaim)throw Error('Surat sedang diproses atau baru dicoba. Coba lagi setelah lima menit.');
 let fileId=catatan.id_drive as string|null;
 if(!fileId){
  const bytes=await buatPdf();
  const namaBerkas=`${p.nomor} - Surat Pemberitahuan Diterima.pdf`;
  if(kip){
   // Simpan ID sebelum unggah agar respons Drive yang hilang tidak menggandakan PDF.
   const rencana:string=catatan.id_drive_rencana??await buatIdDrive();
   if(!catatan.id_drive_rencana){
    const {data:siap,error:galat}=await db.from('surat_penerimaan_pmb').update({id_drive_rencana:rencana})
     .eq('pendaftaran_id',id).eq('verifikasi_token',catatan.verifikasi_token).eq('dicoba_pada',percobaan)
     .is('id_drive_rencana',null).select('pendaftaran_id').maybeSingle();
    if(galat||!siap)throw Error('ID surat KIP belum tersimpan.');
   }
   await simpanPdfDriveDenganId(rencana,bytes,namaBerkas,folder.id);
   fileId=rencana;
  }else fileId=await unggahDrive(bytes,namaBerkas,'application/pdf',folder.id);
  const {data:tersimpan,error:simpan}=await db.from('surat_penerimaan_pmb').update({id_drive:fileId,nama_berkas:namaBerkas,versi_pdf:2,revisi_terbit:Number(catatan.revisi_diminta??0)})
   .eq('pendaftaran_id',id).eq('verifikasi_token',catatan.verifikasi_token).eq('dicoba_pada',percobaan).select('pendaftaran_id').maybeSingle();
  if(simpan||!tersimpan){if(!kip)await hapusDrive(fileId).catch(()=>{});throw Error('Catatan surat gagal disimpan.');}
 }
 const url=(process.env.NEXT_PUBLIC_SITE_URL??'https://pmb-xi.vercel.app')+(kip?'/calon/pendaftaran':'/calon/status');
 if(kip){
  const [akun,sekarang]=await Promise.all([
   db.from('pengguna').select('aktif,peran').eq('id',p.pengguna_id).single(),
   db.from('pendaftaran').select('status,mundur_pada,hasil_pembiayaan').eq('id',id).single()
  ]);
  if(akun.error||sekarang.error)throw Error('Status penerima belum dapat diperiksa.');
  if(!akun.data?.aktif||akun.data.peran!=='calon'||sekarang.data?.status!=='diterima'||sekarang.data.mundur_pada||sekarang.data.hasil_pembiayaan!=='lolos'){
   if(dariAntreanKip)return {dilewati:true};
   throw Error('Penerimaan atau akun calon tidak aktif.');
  }
  const {data:siap,error:cek}=await db.from('surat_penerimaan_pmb').update({galat_pengiriman:'cek_smtp_kip'})
   .eq('pendaftaran_id',id).eq('verifikasi_token',catatan.verifikasi_token).eq('dicoba_pada',percobaan)
   .is('email_terkirim_pada',null).select('pendaftaran_id').maybeSingle();
  if(cek||!siap)throw Error('Status pengiriman surat berubah.');
 }
 try{
  await kirimEmailPenerimaan({email:awal.email,nama:p.nama,nomor:p.nomor,prodi,url,id,kip});
 }catch(e){
  // Jika koneksi terputus sesudah DATA, SMTP mungkin telah menerima email.
  const smtp=e as {command?:string;responseCode?:number}|null;
  if(kip&&smtp?.command==='DATA'&&!smtp.responseCode)throw e;
  await db.from('surat_penerimaan_pmb').update({dicoba_pada:null,galat_pengiriman:'Pengiriman email belum berhasil.'})
   .eq('pendaftaran_id',id).eq('dicoba_pada',percobaan).is('email_terkirim_pada',null);
  throw e;
 }
 const terkirim=new Date().toISOString();
 for(let i=0;i<3;i++){
  const {data:ok,error:catat}=await db.from('surat_penerimaan_pmb').update({email_terkirim_pada:terkirim,dicoba_pada:terkirim,galat_pengiriman:null})
   .eq('pendaftaran_id',id).select('pendaftaran_id').maybeSingle();
  if(ok&&!catat)return {sudah:false};
 }
 throw Error('Penyimpanan status email belum berhasil. Periksa email terkirim.');
}
