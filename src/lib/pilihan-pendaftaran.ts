export type JenjangPmb='S1'|'S2';
export type JalurPmb='non_rpl'|'rpl';
export type KelasPmb='reguler'|'karyawan';
export type PembiayaanPmb='mandiri'|'kip'|'kerjasama';

type Prodi={kode:string;nama:string;jenjang:string};
type Tarif={kode_prodi:string;dibuka:boolean};
type Paket={id:string;kode_prodi:string;jalur:JalurPmb;kelas:KelasPmb;kelompok:string;hasil:string;aktif:boolean;gelombang_id:string|null};

export type OpsiPendaftaran={
 prodi:Prodi;jenjang:JenjangPmb;jalur:JalurPmb;kelas:KelasPmb|null;
 pembiayaan:PembiayaanPmb;kelompok:string;paketId:string|null;
};

export const labelJalurPmb:Record<JalurPmb,string>={non_rpl:'Non-RPL',rpl:'RPL'};
export const labelPembiayaanPmb:Record<PembiayaanPmb,string>={mandiri:'Mandiri',kip:'KIP Kuliah',kerjasama:'Beasiswa Subsidi'};
export const labelMetodeSeleksi:Record<string,string>={rapor:'Rapor',utbk:'UTBK',tka:'TKA',prestasi:'Prestasi',tes:'Tes/Seleksi'};
export const labelTesBelumDibuka='Tes Seleksi · Belum dibuka';

export function seleksiTerbuka(opsi:string[]){
 return opsi.filter(dasar=>dasar!=='tes');
}

export const labelSkemaBayar={bulanan:'Bulanan',semesteran:'Semesteran',lunas:'Sekaligus'} as const;
export type SkemaBayarPmb=keyof typeof labelSkemaBayar;

export function labelRincianBiaya(kode:string,nama:string){
 return kode==='s2_lunas'?nama.replace(/ · lunas$/i,` · ${labelSkemaBayar.lunas}`):nama;
}

export function opsiPendaftaran(prodi:Prodi[],tarif:Tarif[],paket:Paket[],gelombang:string|null,semester?:string){
 const opsi:OpsiPendaftaran[]=[];
 for(const program of prodi){
  const {jenjang}=program;
  if(jenjang!=='S1'&&jenjang!=='S2')continue;
  if((jenjang==='S2'||semester!=='genap')&&tarif.some(t=>t.kode_prodi===program.kode&&t.dibuka)){
   opsi.push({prodi:program,jenjang,jalur:'non_rpl',kelas:jenjang==='S1'?'reguler':null,pembiayaan:'mandiri',kelompok:'reguler',paketId:null});
  }
  if(!gelombang)continue;
  for(const p of paket){
   if(!p.aktif||p.kode_prodi!==program.kode||(p.gelombang_id&&p.gelombang_id!==gelombang))continue;
   if(semester==='genap'&&jenjang==='S1'&&p.jalur!=='rpl')continue;
   if(p.kelompok==='kip'?p.hasil!=='menunggu':!['langsung','menunggu'].includes(p.hasil))continue;
   opsi.push({prodi:program,jenjang,jalur:p.jalur,kelas:jenjang==='S1'?p.kelas:null,
    pembiayaan:p.kelompok==='kip'?'kip':p.kelompok==='kerjasama'?'kerjasama':'mandiri',kelompok:p.kelompok,paketId:p.id});
  }
 }
 return opsi;
}

export function paketUntukPilihan(opsi:OpsiPendaftaran[],pilihan:OpsiPendaftaran|null){
 return opsi.filter(o=>o.prodi.kode===pilihan?.prodi.kode&&o.jalur===pilihan.jalur&&
  o.kelas===pilihan.kelas&&o.pembiayaan===pilihan.pembiayaan);
}
