import 'server-only';
import {adminDb} from './pmb-auth';

export async function biayaDaftarLunasUntukSurat(pendaftaranId:string){
 const db=adminDb();
 const {data:pendaftaran,error:galatPendaftaran}=await db.from('pendaftaran').select('rincian_biaya').eq('id',pendaftaranId).single();
 if(galatPendaftaran||!pendaftaran)throw Error('Data pendaftaran belum dapat diperiksa.');
 const biaya=Number((pendaftaran.rincian_biaya as {biaya_daftar?:unknown}|null)?.biaya_daftar);
 if(!Number.isFinite(biaya)||biaya<0)throw Error('Biaya daftar pendaftaran belum dapat diperiksa.');
 const {data:tagihan,error:galatTagihan}=await db.from('tagihan').select('nominal,status').eq('aktif',true).eq('pendaftaran_id',pendaftaranId).eq('jenis','pendaftaran');
 if(galatTagihan)throw Error('Status pembayaran biaya daftar belum dapat diperiksa.');
 if(biaya>0&&!tagihan?.some(item=>item.nominal>0))return false;
 return !(tagihan??[]).some(item=>item.nominal>0&&item.status!=='lunas');
}
