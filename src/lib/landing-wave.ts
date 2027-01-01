export type Gelombang={id:string;konfigurasi_id:string;nama:string;mulai:string;selesai:string;aktif:boolean;potongan_ipi_persen:number};
export type TarifGelombang={gelombang_id:string;kode_prodi:string;ipi:number|null};

export function tanggalWib(value:string){
 return new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date(value));
}

export function akhirGelombang(value:string){return tanggalWib(new Date(new Date(value).getTime()-1).toISOString())}

export function statusGelombang(wave:Gelombang,now=Date.now()){
 if(now<new Date(wave.mulai).getTime())return 'Akan datang';
 if(now>=new Date(wave.selesai).getTime())return 'Selesai';
 return 'Aktif';
}

export function gelombangUtama(waves:Gelombang[],now=Date.now()){
 const enabled=waves.filter(w=>w.aktif).sort((a,b)=>a.mulai.localeCompare(b.mulai));
 return enabled.find(w=>statusGelombang(w,now)==='Aktif')??enabled.find(w=>statusGelombang(w,now)==='Akan datang')??null;
}
