import 'server-only';
import {adminDb} from './pmb-auth';
import {prosesSuratPenerimaan} from './proses-surat';
import {buatBuktiNim} from './bukti-nim';
import {unggahDrive} from './drive';
import {pastikanFolderCalon} from './folder-calon';

export async function perbaruiDokumenKoreksi(id:string){
 const db=adminDb();
 const {data:surat,error}=await db.from('surat_penerimaan_pmb').select('revisi_diminta,revisi_terbit,otomatis_kip,email_terkirim_pada').eq('pendaftaran_id',id).maybeSingle();
 if(error)throw Error('Status revisi surat belum dapat dibaca.');
 const revisi=!!surat&&surat.revisi_diminta>surat.revisi_terbit;
 const kirimKip=!!surat?.otomatis_kip&&!surat.email_terkirim_pada;
 if(revisi||kirimKip)await prosesSuratPenerimaan(id,revisi,kirimKip?'otomatis_kip':'manual');
 const {data:n,error:nError}=await db.from('penerbitan_nim_pmb').select('nim,id_drive,verifikasi_token,diterbitkan_pada,perlu_pdf_ulang').eq('pendaftaran_id',id).eq('status_nim','berlaku').maybeSingle();
 if(nError)throw Error('Status revisi NIM belum dapat dibaca.');
 if(!n?.perlu_pdf_ulang)return;
 if(!n.id_drive)throw Error('Bukti NIM perlu diterbitkan dahulu.');
 const {data:p}=await db.from('pendaftaran').select('nomor,nama,kode_prodi').eq('id',id).single();
 if(!p)throw Error('Data calon belum dapat dibaca.');
 const {data:prodi}=await db.from('program_studi').select('nama').eq('kode',p.kode_prodi).single();
 const bytes=await buatBuktiNim({nomor:p.nomor,nim:n.nim,nama:p.nama,prodi:prodi?.nama??p.kode_prodi,tanggal:n.diterbitkan_pada,urlVerifikasi:`${process.env.NEXT_PUBLIC_SITE_URL??'https://pmb-xi.vercel.app'}/verifikasi/nim?token=${n.verifikasi_token}`});
 const folder=await pastikanFolderCalon(id),namaBerkas=`${p.nomor} - Bukti NIM ${n.nim} - Revisi.pdf`;
 const file=await unggahDrive(bytes,namaBerkas,'application/pdf',folder.id);
 const {data:published,error:write}=await db.from('penerbitan_nim_pmb').update({id_drive:file,nama_berkas:namaBerkas,perlu_pdf_ulang:false}).eq('pendaftaran_id',id).eq('verifikasi_token',n.verifikasi_token).eq('perlu_pdf_ulang',true).select('pendaftaran_id').maybeSingle();
 if(write||!published)throw Error('Status revisi NIM belum tersimpan.');
}
