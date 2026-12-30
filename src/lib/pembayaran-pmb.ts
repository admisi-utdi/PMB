export const labelLunasKip='Lunas · KIP Kuliah (100%)';

// Pesan dari fungsi penetapan dan penerimaan masih memakai istilah internal Keuangan.
export function pesanPembiayaanKip(pesan:string){
 return pesan.replace(/\bvoucher KIP(?: Kuliah)?\b/gi,'pembiayaan KIP Kuliah');
}

type PendaftaranBiaya={id:string;rincian_biaya?:{biaya_daftar?:number|null}|null};
type TagihanBiaya={pendaftaran_id:string;jenis:string;nominal:number;status:string};

export function biayaDaftarTerverifikasi(pendaftaran:PendaftaranBiaya,tagihan:readonly TagihanBiaya[]){
 const biaya=Number(pendaftaran.rincian_biaya?.biaya_daftar);
 if(!Number.isFinite(biaya)||biaya<0)return false;
 const biayaDaftar=tagihan.filter(t=>t.pendaftaran_id===pendaftaran.id&&t.jenis==='pendaftaran');
 return (biaya===0||biayaDaftar.some(t=>t.nominal>0))&&biayaDaftar.every(t=>t.nominal<=0||t.status==='lunas');
}

type TagihanRegistrasi = {jenis:string; nominal:number; status:string; pembayar:string; urutan?:number};
export function registrasiDitanggungKip(p:{
 status:string;mundur_pada?:string|null;hasil_pembiayaan:string|null;
 rincian_biaya?:{kelompok?:string;tagihan_pertama?:number|null}|null;
}|null){
 return p?.hasil_pembiayaan==='lolos' && p.rincian_biaya?.kelompok==='kip' &&
  p.rincian_biaya.tagihan_pertama===0 && !p.mundur_pada && p.status!=='ditolak';
}

export function registrasiKipLunas(t:TagihanRegistrasi & {rincian?:unknown}){
 return t.jenis==='kuliah_pertama' && t.nominal===0 && t.status==='lunas' && t.pembayar==='program'
  && Array.isArray(t.rincian) && t.rincian.some(item=>item?.kode==='kip');
}
// Tagihan lama bisa sudah lunas tanpa informasi bruto. Jangan menebak nominalnya.
export function nominalVoucherKip(t:TagihanRegistrasi & {rincian?:unknown}){
 if(!registrasiKipLunas(t)||!Array.isArray(t.rincian))return null;
 const nilai=t.rincian.find(item=>item?.kode==='kip'&&item.persen_voucher===100)?.nominal_voucher;
 return Number.isSafeInteger(nilai)&&nilai>0?Number(nilai):null;
}
type PembiayaanRegistrasi = {hasil_pembiayaan?:string|null; rincian_biaya?:{individual?:unknown; tagihan_pertama?:number|null}|null};

// Hanya tagihan awal yang menjadi syarat NIM. Angsuran semester berikutnya tetap berjalan sendiri.
export function registrasiTerverifikasi(calon:PembiayaanRegistrasi, tagihan:readonly TagihanRegistrasi[]) {
 if (calon.hasil_pembiayaan==='menunggu') return false;
 const awal = tagihan.filter(t=>t.pembayar==='calon' && (t.jenis==='kuliah_pertama' || t.jenis==='ipi' && t.urutan===1));
 if (awal.some(t=>t.nominal>0 && t.status!=='lunas')) return false;
 if (calon.hasil_pembiayaan==='lolos') return true;
 if (awal.some(t=>t.jenis==='kuliah_pertama' && (t.nominal>0 || calon.rincian_biaya?.individual && t.status==='lunas'))) return true;
 const totalAwal = calon.rincian_biaya?.tagihan_pertama;
 return !!totalAwal && totalAwal>0 && awal.some(t=>t.jenis==='ipi' && t.nominal===totalAwal);
}
