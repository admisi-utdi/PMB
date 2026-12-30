import 'server-only';
import {adminDb} from './pmb-auth';
import {buatIdDrive,gantiIsiDrive,pindahDanNamaiDrive,simpanPdfDriveDenganId,unggahDrive} from './drive';
import {buatSuratPenerimaan} from './surat-penerimaan';
import {konteksSurat} from './konteks-surat';
import {kirimEmailPenerimaan} from './email-penerimaan';
import {pastikanFolderCalon,rapikanBerkasCalon} from './folder-calon';
import {biayaDaftarLunasUntukSurat} from './syarat-surat-penerimaan';

type ModeKirim='manual'|'otomatis_kip'|'otomatis_pmb'|'konfirmasi_belum_terkirim';
export async function prosesSuratPenerimaan(id:string,perbaruiPdf=false,mode:ModeKirim='manual'){
 const db=adminDb();
 const dariAntrean=mode==='otomatis_kip'||mode==='otomatis_pmb';
 const {data:p,error}=await db.from('pendaftaran').select('id,nomor,nama,kode_prodi,konfigurasi_id,gelombang_id,cara_kuliah,status,diterima_pada,mundur_pada,hasil_pembiayaan,rincian_biaya,pengguna_id').eq('id',id).single();
 const kip=p?.hasil_pembiayaan==='lolos'&&p.rincian_biaya?.kelompok==='kip';
 if(dariAntrean&&!error&&(kip!==(mode==='otomatis_kip')||p?.status!=='diterima'||p.mundur_pada))return {dilewati:true};
 if(error||!p||p.status!=='diterima'||p.mundur_pada)throw Error('Pendaftaran belum diterima atau sudah mengundurkan diri.');
 if(!await biayaDaftarLunasUntukSurat(id))throw Error('Surat penerimaan menunggu pelunasan biaya daftar yang dikonfirmasi Keuangan UTDI.');
 const {data:awal,error:galatAwal}=await db.from('data_awal_pendaftaran').select('email').eq('pendaftaran_id',id).single();
 if(galatAwal)throw Error('Data kontak calon belum dapat diperiksa.');
 const email=awal?.email?.trim();
 if(!email){
  if(dariAntrean)return {dilewati:true};
  throw Error('Alamat email calon tidak tersedia.');
 }
 if(dariAntrean&&!p.pengguna_id)return {dilewati:true};
 const {data:surat,error:galatSurat}=await db.from('surat_penerimaan_pmb').select('*').eq('pendaftaran_id',id).maybeSingle();
 if(galatSurat)throw Error('Status surat belum dapat diperiksa.');
 if(dariAntrean&&(!surat?.[mode]||(!perbaruiPdf&&surat.email_terkirim_pada)))return {dilewati:true};
 if(dariAntrean&&!surat?.email_terkirim_pada){
  const akun=await db.from('pengguna').select('aktif,peran').eq('id',p.pengguna_id).maybeSingle();
  if(akun.error)throw Error('Status penerima belum dapat diperiksa.');
  if(!akun.data?.aktif||akun.data.peran!=='calon')return {dilewati:true};
 }
 let catatan=surat;
 if(!catatan){const {data:baru,error:buat}=await db.from('surat_penerimaan_pmb').upsert({pendaftaran_id:id},{onConflict:'pendaftaran_id'}).select('*').single();if(buat||!baru)throw Error('Antrean surat belum tersedia. Jalankan migrasi surat penerimaan.');catatan=baru}
 if(!catatan.verifikasi_token)throw Error('Token validasi surat belum tersedia. Jalankan migrasi verifikasi surat.');
 const [profil,{data:tagihan,error:galatTagihan}]=await Promise.all([
  konteksSurat(db,p),
  db.from('tagihan').select('jenis,urutan,nominal,status,kredit_pengalihan,pembayar,rincian,jatuh_tempo').eq('aktif',true)
    .eq('pendaftaran_id',id).eq('urutan',1).order('jatuh_tempo',{ascending:true}),
 ]);
 if(galatTagihan)throw Error('Rincian tagihan registrasi belum dapat diperiksa.');
 const prodi=[profil.jenjang,profil.prodi].filter(Boolean).join(' ');
 const folder=kip||dariAntrean?await pastikanFolderCalon(id):await rapikanBerkasCalon(id);
 if(catatan.id_drive&&Number(catatan.revisi_diminta??0)<=Number(catatan.revisi_terbit??0))await pindahDanNamaiDrive(catatan.id_drive,catatan.nama_berkas??`${p.nomor} - Surat Pemberitahuan Diterima.pdf`,folder.id);
 const buatPdf=()=>buatSuratPenerimaan({...profil,diterima:p.diterima_pada,revisi:Number(catatan.revisi_diminta??0),
  tagihan:tagihan??[],biayaDaftar:tagihan?.find(t=>t.jenis==='pendaftaran'&&t.status==='lunas')?.nominal,
  menungguTarif:p.hasil_pembiayaan==='menunggu'||p.rincian_biaya?.verifikasi_tarif_kip==='menunggu',
  urlVerifikasi:`${process.env.NEXT_PUBLIC_SITE_URL??'https://pmb-xi.vercel.app'}/verifikasi/surat?token=${catatan.verifikasi_token}`});
 if(Number(catatan.revisi_diminta??0)>Number(catatan.revisi_terbit??0)){
  const revisi=Number(catatan.revisi_diminta),namaBerkas=`${p.nomor} - Surat Pemberitahuan Diterima - Revisi ${revisi}.pdf`;
  const baru=await unggahDrive(await buatPdf(),namaBerkas,'application/pdf',folder.id);
  const {data:diterbitkan,error:terbit}=await db.from('surat_penerimaan_pmb').update({id_drive:baru,nama_berkas:namaBerkas,versi_pdf:3,revisi_terbit:revisi}).eq('pendaftaran_id',id).eq('verifikasi_token',catatan.verifikasi_token).eq('revisi_diminta',revisi).eq('revisi_terbit',Number(catatan.revisi_terbit??0)).select('pendaftaran_id').maybeSingle();
  if(terbit||!diterbitkan)throw Error('Data surat berubah ketika diterbitkan ulang; antrean akan memeriksa revisi terbaru.');
  catatan={...catatan,id_drive:baru,nama_berkas:namaBerkas,revisi_terbit:revisi,versi_pdf:3};
  if(catatan.email_terkirim_pada)return {sudah:true,pdfDiperbarui:true};
 }else if(catatan.id_drive&&perbaruiPdf){
  await gantiIsiDrive(catatan.id_drive,await buatPdf(),'application/pdf');
  const {error:perbarui}=await db.from('surat_penerimaan_pmb').update({versi_pdf:3,revisi_terbit:Number(catatan.revisi_diminta??0)}).eq('pendaftaran_id',id).eq('revisi_diminta',Number(catatan.revisi_diminta??0));
  if(perbarui)throw Error('PDF diperbarui, tetapi versi surat belum tercatat.');
 }
 if(catatan.email_terkirim_pada)return {sudah:true,pdfDiperbarui:!!catatan.id_drive&&perbaruiPdf};
 // SMTP mungkin sudah menerima pesan saat koneksi ke DB terputus. Jangan kirim ulang
 // otomatis sampai petugas memeriksa email terkirim melalui detail pendaftaran.
 if(['cek_smtp_kip','cek_smtp_pmb'].includes(catatan.galat_pengiriman)){
  if(dariAntrean)return {dilewati:true};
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
  // Simpan ID sebelum unggah agar respons Drive yang hilang tidak menggandakan PDF.
  const rencana:string=catatan.id_drive_rencana??await buatIdDrive();
  if(!catatan.id_drive_rencana){
   const {data:siap,error:galat}=await db.from('surat_penerimaan_pmb').update({id_drive_rencana:rencana})
    .eq('pendaftaran_id',id).eq('verifikasi_token',catatan.verifikasi_token).eq('dicoba_pada',percobaan)
    .is('id_drive_rencana',null).select('pendaftaran_id').maybeSingle();
   if(galat||!siap)throw Error('ID surat belum tersimpan.');
  }
  await simpanPdfDriveDenganId(rencana,bytes,namaBerkas,folder.id);
  fileId=rencana;

  const {data:tersimpan,error:simpan}=await db.from('surat_penerimaan_pmb').update({id_drive:fileId,nama_berkas:namaBerkas,versi_pdf:3,revisi_terbit:Number(catatan.revisi_diminta??0)})
   .eq('pendaftaran_id',id).eq('verifikasi_token',catatan.verifikasi_token).eq('dicoba_pada',percobaan).select('pendaftaran_id').maybeSingle();
  if(simpan||!tersimpan)throw Error('Catatan surat gagal disimpan.');
 }
 const url=(process.env.NEXT_PUBLIC_SITE_URL??'https://pmb-xi.vercel.app')+'/calon/pendaftaran';
 if(kip||dariAntrean){
  const [akun,sekarang,kontak]=await Promise.all([
   db.from('pengguna').select('aktif,peran').eq('id',p.pengguna_id).maybeSingle(),
   db.from('pendaftaran').select('status,mundur_pada,hasil_pembiayaan,rincian_biaya,pengguna_id').eq('id',id).single(),
   db.from('data_awal_pendaftaran').select('email').eq('pendaftaran_id',id).single(),
  ]);
  if(akun.error||sekarang.error||kontak.error)throw Error('Status penerima belum dapat diperiksa.');
  if(kontak.data?.email?.trim()!==email)throw Error('Alamat penerima berubah. Periksa email sebelum mencoba kembali.');
  if(!akun.data?.aktif||akun.data.peran!=='calon'||sekarang.data?.status!=='diterima'||sekarang.data.mundur_pada||sekarang.data.pengguna_id!==p.pengguna_id||
     sekarang.data.hasil_pembiayaan!==p.hasil_pembiayaan||sekarang.data.rincian_biaya?.kelompok!==p.rincian_biaya?.kelompok){
   if(dariAntrean)return {dilewati:true};
   throw Error('Penerimaan atau akun calon tidak aktif.');
  }
 }
 const {data:siap,error:cek}=await db.from('surat_penerimaan_pmb').update({galat_pengiriman:kip?'cek_smtp_kip':'cek_smtp_pmb'})
  .eq('pendaftaran_id',id).eq('verifikasi_token',catatan.verifikasi_token).eq('dicoba_pada',percobaan)
  .is('email_terkirim_pada',null).select('pendaftaran_id').maybeSingle();
 if(cek||!siap)throw Error('Status pengiriman surat berubah.');
 try{
  await kirimEmailPenerimaan({email,nama:p.nama,nomor:p.nomor,prodi,url,id,kip});
 }catch(e){
  // Jika koneksi terputus sesudah DATA, SMTP mungkin telah menerima email.
  const smtp=e as {command?:string;responseCode?:number}|null;
  if(smtp?.command==='DATA'&&!smtp.responseCode)throw e;
  await db.from('surat_penerimaan_pmb').update({dicoba_pada:null,galat_pengiriman:'Pengiriman email belum berhasil.'})
   .eq('pendaftaran_id',id).eq('dicoba_pada',percobaan).is('email_terkirim_pada',null);
  throw e;
 }
 const terkirim=new Date().toISOString();
 for(let i=0;i<3;i++){
  const {data:ok,error:catat}=await db.from('surat_penerimaan_pmb').update({email_terkirim_pada:terkirim,dicoba_pada:terkirim,galat_pengiriman:null})
   .eq('pendaftaran_id',id).eq('verifikasi_token',catatan.verifikasi_token).eq('dicoba_pada',percobaan).select('pendaftaran_id').maybeSingle();
  if(ok&&!catat)return {sudah:false};
 }
 throw Error('Penyimpanan status email belum berhasil. Periksa email terkirim.');
}
