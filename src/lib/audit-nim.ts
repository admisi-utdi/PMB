export type PembayaranAuditNim={status:string;nominal:number;divalidasi_pada:string|null;metode:string|null};
export type RekamAuditNim={nim:string;nama:string;nomor_daftar:string;pendaftaran_id:string;status:string;sumber:'penerbitan'|'koreksi';diterbitkan_pada?:string|null;diaktivasi_pada?:string|null;dilepas_pada?:string|null;alasan?:string|null;
 dikirim_pada?:string|null;pembayaran_pendaftaran?:PembayaranAuditNim|null;pembayaran_registrasi?:PembayaranAuditNim|null;
 pindah_prodi?:{dari:string;ke:string;dicatat_pada:string}[]};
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
export type FilterAuditNim={urutan:string;nim:string;nama:string;nomor:string;kelas:string;status:string};
export function cocokFilterAuditNim(slot:ReturnType<typeof slotAuditNim>,filter:FilterAuditNim,jenjang:string){
 if(filter.urutan&&slot.urutan!==Number(filter.urutan))return false;
 if(filter.status&&slot.status!==filter.status)return false;
 const kelas=(r:RekamAuditNim)=>jenjang==='S2'?'tanpa_kelas':r.nim[5]==='1'?'karyawan':r.nim[5]==='0'?'pagi':'tidak_dikenal';
 if(filter.kelas==='kosong'&&slot.utama.length)return false;
 const nim=filter.nim.trim(),nama=filter.nama.trim().toLocaleLowerCase('id'),nomor=filter.nomor.trim();
 if(!nim&&!nama&&!nomor&&(!filter.kelas||filter.kelas==='kosong'))return true;
 return slot.utama.some(r=>(!nim||r.nim.includes(nim))&&(!nama||r.nama.toLocaleLowerCase('id').includes(nama))&&(!nomor||r.nomor_daftar.includes(nomor))&&(!filter.kelas||kelas(r)===filter.kelas));
}
