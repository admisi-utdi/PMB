export function namaDriveAman(nama:string){
 return nama.normalize('NFKC').replace(/[\\/<>:"|?*\x00-\x1f]/g,' ').replace(/\s+/g,' ').trim().slice(0,120);
}

const labelTahapTiga:Record<string,string>={
 pas_foto:'Pas foto',kartu_keluarga:'Kartu Keluarga',surat_bebas_narkoba:'Surat Keterangan Bebas Narkoba'
};
export function labelBerkasPendaftaran(jenis:string, syarat:{jenis:string;nama:string}[]) {
 return syarat.find(item=>item.jenis===jenis)?.nama || labelTahapTiga[jenis] || jenis.replaceAll('_',' ');
}

export function namaBerkasPendaftaran(nomor:string, label:string, ekstensi:string) {
 return nomor+' - '+namaDriveAman(label)+(ekstensi ? '.'+ekstensi : '');
}

export function ekstensiPendaftaran(nama:string) {
 return /\.(pdf|png|jpe?g)$/i.exec(nama)?.[1].toLowerCase().replace('jpeg','jpg')??'';
}
