export function labelKomponenPaket(kode:string,nama:string,satuan:string){
 if(kode==='anvullen'&&nama.includes('?'))return 'Anvullen / SKS (jumlah menunggu asesmen)';
 return kode.startsWith('berkala')?(satuan==='bulan'&&nama.startsWith('SPP ')?nama:`SPP per ${satuan}`):nama;
}
