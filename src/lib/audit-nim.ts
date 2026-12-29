export type RekamAuditNim={nim:string;nama:string;nomor_daftar:string;pendaftaran_id:string;status:string;sumber:'penerbitan'|'koreksi';diterbitkan_pada?:string|null;diaktivasi_pada?:string|null;dilepas_pada?:string|null;alasan?:string|null};
export function jumlahSlotAuditNim(data:readonly RekamAuditNim[]){
 const tertinggi=data.reduce((n,r)=>Math.max(n,Number(r.nim.slice(-3))||0),0);
 return Math.min(999,tertinggi<=35?35:35+Math.ceil((tertinggi-35)/10)*10);
}
export function slotAuditNim(urutan:number,data:readonly RekamAuditNim[]){
 const riwayat=data.filter(r=>Number(r.nim.slice(-3))===urutan);
 const berlaku=riwayat.filter(r=>r.sumber==='penerbitan'&&r.status==='berlaku');
 const cadangan=riwayat.filter(r=>r.sumber==='koreksi');
 const benturan=berlaku.length>1||berlaku.length>0&&cadangan.length>0;
 return {urutan,riwayat,utama:berlaku.length?berlaku:cadangan,status:benturan?'benturan':berlaku.length?'terpakai':cadangan.length?'dicadangkan':'kosong'} as const;
}
