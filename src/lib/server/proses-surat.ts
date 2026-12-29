import 'server-only';
import {adminDb} from './pmb-auth';
import {gantiIsiDrive,hapusDrive,pindahDanNamaiDrive,unggahDrive} from './drive';
import {buatSuratPenerimaan} from './surat-penerimaan';
import {kirimEmailPenerimaan} from './email-penerimaan';
import {rapikanBerkasCalon} from './folder-calon';
import {biayaDaftarLunasUntukSurat} from './syarat-surat-penerimaan';

export async function prosesSuratPenerimaan(id:string,perbaruiPdf=false){
 const db=adminDb();
 const {data:p,error}=await db.from('pendaftaran').select('id,nomor,nama,kode_prodi,status,diterima_pada,paket_biaya_id,mundur_pada').eq('id',id).single();
 if(error||!p||p.status!=='diterima'||p.mundur_pada)throw Error('Pendaftaran belum diterima atau sudah mengundurkan diri.');
 if(!await biayaDaftarLunasUntukSurat(id))throw Error('Surat penerimaan menunggu pelunasan biaya daftar yang dikonfirmasi Keuangan UTDI.');
 const {data:awal}=await db.from('data_awal_pendaftaran').select('email,jalur_masuk').eq('pendaftaran_id',id).single();
 if(!awal?.email)throw Error('Alamat email calon tidak tersedia.');
 const [{data:surat},{data:program},{data:tagihan}]=await Promise.all([
  db.from('surat_penerimaan_pmb').select('*').eq('pendaftaran_id',id).single(),
  db.from('program_studi').select('nama').eq('kode',p.kode_prodi).single(),
  db.from('tagihan').select('nominal,jatuh_tempo').eq('aktif',true).eq('pendaftaran_id',id).eq('jenis','kuliah_pertama').order('jatuh_tempo',{ascending:true}).limit(1).maybeSingle()
 ]);
 let catatan=surat;
 if(!catatan){const {data:baru,error:buat}=await db.from('surat_penerimaan_pmb').upsert({pendaftaran_id:id},{onConflict:'pendaftaran_id'}).select('*').single();if(buat||!baru)throw Error('Antrean surat belum tersedia. Jalankan migrasi surat penerimaan.');catatan=baru}
 if(!catatan.verifikasi_token)throw Error('Token validasi surat belum tersedia. Jalankan migrasi verifikasi surat.');
 const folder=await rapikanBerkasCalon(id);
 if(catatan.id_drive&&Number(catatan.revisi_diminta??0)<=Number(catatan.revisi_terbit??0))await pindahDanNamaiDrive(catatan.id_drive,catatan.nama_berkas??`${p.nomor} - Surat Pemberitahuan Diterima.pdf`,folder.id);
 const buatPdf=()=>buatSuratPenerimaan({nomor:p.nomor,nama:p.nama,prodi:program?.nama??p.kode_prodi,jalur:awal.jalur_masuk==='rpl'?'RPL':p.paket_biaya_id?'Paket khusus':'Reguler',diterima:p.diterima_pada??new Date().toISOString(),tagihan:Number(tagihan?.nominal??0),tempo:tagihan?.jatuh_tempo??null,urlVerifikasi:`${process.env.NEXT_PUBLIC_SITE_URL??'https://pmb-xi.vercel.app'}/verifikasi/surat?token=${catatan.verifikasi_token}`});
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
 const batas=new Date(Date.now()-5*60_000).toISOString();
 const {data:klaim,error:klaimError}=await db.from('surat_penerimaan_pmb').update({dicoba_pada:new Date().toISOString()}).eq('pendaftaran_id',id).is('email_terkirim_pada',null).or(`dicoba_pada.is.null,dicoba_pada.lt.${batas}`).select('pendaftaran_id').maybeSingle();
 if(klaimError||!klaim)throw Error('Surat sedang diproses atau baru dicoba. Coba lagi setelah lima menit.');
 let fileId=catatan.id_drive as string|null;
 if(!fileId){
  const bytes=await buatPdf();
  const namaBerkas=`${p.nomor} - Surat Pemberitahuan Diterima.pdf`;
  fileId=await unggahDrive(bytes,namaBerkas,'application/pdf',folder.id);
  const {error:simpan}=await db.from('surat_penerimaan_pmb').update({id_drive:fileId,nama_berkas:namaBerkas,versi_pdf:2,revisi_terbit:Number(catatan.revisi_diminta??0)}).eq('pendaftaran_id',id);
  if(simpan){await hapusDrive(fileId).catch(()=>{});throw Error('Catatan surat gagal disimpan.');}
 }
 const url=`${process.env.NEXT_PUBLIC_SITE_URL??'https://pmb-xi.vercel.app'}/calon/status`;
 try{
  await kirimEmailPenerimaan({email:awal.email,nama:p.nama,nomor:p.nomor,prodi:program?.nama??p.kode_prodi,url});
  await db.from('surat_penerimaan_pmb').update({email_terkirim_pada:new Date().toISOString(),dicoba_pada:new Date().toISOString(),galat_pengiriman:null}).eq('pendaftaran_id',id);
  return {sudah:false};
 }catch(e){await db.from('surat_penerimaan_pmb').update({dicoba_pada:new Date().toISOString(),galat_pengiriman:e instanceof Error?e.message.slice(0,300):'Pengiriman email gagal'}).eq('pendaftaran_id',id);throw e}
}
