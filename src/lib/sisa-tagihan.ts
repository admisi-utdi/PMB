/** Nominal yang masih perlu dibayar setelah alokasi dari transaksi terdahulu. */
export function sisaTagihan(t:{nominal:number;kredit_pengalihan?:number|null;status?:string}){
 return t.status==='lunas'?0:Math.max(0,Number(t.nominal)-Number(t.kredit_pengalihan??0));
}
