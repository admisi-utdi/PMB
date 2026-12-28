import {labelKelasPmb} from './kelas-pmb';

export function labelKomponenPaket(kode:string,nama:string,satuan:string){
 if(kode.startsWith('berkala')&&satuan==='sekali')return 'SPP sekaligus sampai lulus';
 if(kode==='anvullen'&&nama.includes('?'))return 'Anvullen / SKS (jumlah menunggu asesmen)';
 return kode.startsWith('berkala')?(satuan==='bulan'&&nama.startsWith('SPP ')?nama:`SPP per ${satuan}`):nama;
}

export function labelRplPublik(kategori:string|null,kelas:string,jenjang?:string){
 const asal=kategori==='internal'?'Dari UTDI':kategori==='eksternal'?'Luar UTDI':'Asal pendidikan belum ditetapkan';
 return jenjang==='S2'?asal:`${asal} · Kelas ${labelKelasPmb(kelas,jenjang)}`;
}
