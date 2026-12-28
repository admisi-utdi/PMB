type PendaftaranBiaya={id:string;rincian_biaya?:{biaya_daftar?:number|null}|null};
type TagihanBiaya={pendaftaran_id:string;jenis:string;nominal:number;status:string};

export function biayaDaftarTerverifikasi(pendaftaran:PendaftaranBiaya,tagihan:readonly TagihanBiaya[]){
 const biaya=Number(pendaftaran.rincian_biaya?.biaya_daftar);
 if(!Number.isFinite(biaya)||biaya<0)return false;
 const biayaDaftar=tagihan.filter(t=>t.pendaftaran_id===pendaftaran.id&&t.jenis==='pendaftaran');
 return (biaya===0||biayaDaftar.some(t=>t.nominal>0))&&biayaDaftar.every(t=>t.nominal<=0||t.status==='lunas');
}
