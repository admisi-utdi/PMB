export function namaPeriodeRingkas(nama:string){
 return nama.replace(/(?:\s*·\s*revisi)+\s*$/i,'').trim();
}
export function labelVersiPmb(versi:{nama:string;status:string;terbit_pada?:string|null;dibuat_pada?:string|null}){
 const tanggal=versi.status==='rancangan'?versi.dibuat_pada:versi.terbit_pada;
 const status=versi.status==='terbit'?'Terbit':versi.status==='rancangan'?'Rancangan':'Arsip';
 const waktu=tanggal?new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).format(new Date(tanggal)).replace(/\./g,':'):'';
 return `${namaPeriodeRingkas(versi.nama)} · ${status}${waktu?' · '+waktu+' WIB':''}`;
}
