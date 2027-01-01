import 'server-only';
import {adminDb} from './pmb-auth';
import {buatFolderDrive,cariFolderDrive,namaDriveAman,pindahDanNamaiDrive} from './drive';

export async function pastikanFolderCalon(pendaftaranId:string){
 const db=adminDb();
 const {data:p,error}=await db.from('pendaftaran').select('id,nomor,nama').eq('id',pendaftaranId).single();
 if(error||!p)throw Error('Pendaftaran tidak ditemukan.');
 const root=process.env.GOOGLE_DRIVE_FOLDER_ID;
 if(!root)throw Error('Folder induk Google Drive belum dikonfigurasi.');
 const nama=`${p.nomor} - ${namaDriveAman(p.nama)}`;
 const {data:existing}=await db.from('folder_drive_pmb').select('id_drive').eq('pendaftaran_id',p.id).maybeSingle();
 if(existing?.id_drive)return {id:existing.id_drive as string,nomor:p.nomor as string};
 let id=await cariFolderDrive(nama,root);
 if(!id)id=await buatFolderDrive(nama,root);
 const {error:simpan}=await db.from('folder_drive_pmb').upsert({pendaftaran_id:p.id,id_drive:id,nama_folder:nama},{onConflict:'pendaftaran_id'});
 if(simpan)throw Error('Folder sudah dibuat, tetapi catatan folder belum tersimpan.');
 return {id,nomor:p.nomor as string};
}

const labelTahapTiga:Record<string,string>={
 pas_foto:'Pas foto',kartu_keluarga:'Kartu Keluarga',surat_bebas_narkoba:'Surat Keterangan Bebas Narkoba'
};
export function labelBerkasPendaftaran(jenis:string, syarat:{jenis:string;nama:string}[]) {
 return syarat.find(item=>item.jenis===jenis)?.nama || labelTahapTiga[jenis] || jenis.replaceAll('_',' ');
}

export function namaBerkasPendaftaran(nomor:string, label:string, ekstensi:string) {
 return nomor+' - '+namaDriveAman(label)+(ekstensi ? '.'+ekstensi : '');
}

export async function tujuanUnggahRegistrasi(pendaftaranId:unknown,pemilik:string,jenis:string,ext:string){
 if(typeof pendaftaranId!=='string'||!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(pendaftaranId))throw Error('Dokumen registrasi tidak valid.');
 if(jenis.startsWith('surat_kip_')){
  if(ext!=='pdf'||!['surat_kip_tidak_mundur','surat_kip_mahasiswa','surat_kip_orang_tua'].includes(jenis))throw Error('Jenis surat KIP tidak valid.');
  if(process.env.NEXT_PUBLIC_DRIVE_UPLOAD_ENABLED!=='true')return null;
  const folder=await pastikanFolderCalon(pendaftaranId);
  return {parent:folder.id,nama:`${folder.nomor} - ${namaDriveAman(jenis.replaceAll('_',' '))} - ${crypto.randomUUID().slice(0,8)}.pdf`};
 }
 const mime=ext==='pdf'?'application/pdf':ext==='png'?'image/png':'image/jpeg';
 const kip=jenis.startsWith('kip_pasca_');
 const {data,error}=await adminDb().rpc(kip?'aturan_unggah_kip_pmb':'aturan_unggah_tahap3_pmb',{p_id:pendaftaranId,p_pemilik:pemilik,p_jenis:jenis}).maybeSingle<{nama:string;format_berkas:string[]}>();
 if(error||!data?.format_berkas.includes(mime))throw Error(kip?'Unggahan Khusus KIP belum tersedia atau formatnya tidak sesuai.':'Dokumen atau format unggahan Tahap 3 tidak tersedia.');
 if(process.env.NEXT_PUBLIC_DRIVE_UPLOAD_ENABLED!=='true')return null;
 const folder=await pastikanFolderCalon(pendaftaranId);
 return {parent:folder.id,nama:`${folder.nomor} - ${kip?'KIP - ':''}${namaDriveAman(data.nama)}.${ext}`};
}

export async function rapikanBerkasCalon(pendaftaranId:string){
 const db=adminDb();const folder=await pastikanFolderCalon(pendaftaranId);
 const [{data:berkas,error},{data:awal}]=await Promise.all([
  db.from('berkas_pendaftaran').select('id,jenis,lokasi_berkas').eq('pendaftaran_id',pendaftaranId),
  db.from('data_awal_pendaftaran').select('persyaratan_saat_daftar').eq('pendaftaran_id',pendaftaranId).single()
 ]);
 if(error)throw Error('Daftar berkas calon belum dapat dibaca.');
 const syarat=(awal?.persyaratan_saat_daftar??[]) as {jenis:string;nama:string}[];
 for(const item of berkas??[]){
  if(!item.lokasi_berkas.includes('/drive/')||item.jenis.startsWith('kip_pasca_'))continue;
  const {data:unggahan}=await db.from('unggahan_drive_pmb').select('id_drive,mime').eq('lokasi_berkas',item.lokasi_berkas).eq('pendaftaran_id',pendaftaranId).maybeSingle();
  if(!unggahan)throw Error(`Catatan Drive untuk ${item.jenis} belum ditemukan.`);
  const ext=unggahan.mime==='application/pdf'?'pdf':unggahan.mime==='image/png'?'png':'jpg';
  const nama=namaBerkasPendaftaran(folder.nomor,labelBerkasPendaftaran(item.jenis,syarat),ext);
  await pindahDanNamaiDrive(unggahan.id_drive,nama,folder.id);
 }
 return folder;
}
