export type BarisMatriks={kode:string;jalur:string;kelas:string;dana:string;asal:string;bayar:string;paket_id:string|null;kunci:string;buka:boolean};
export type ProdiMatriks={kode:string;nama:string;jenjang:string};
export const labelMatriks:Record<string,string>={non_rpl:'Non-RPL',rpl:'RPL',reguler:'Pagi',karyawan:'Malam (Karyawan)',mandiri:'Mandiri',kip:'KIP Kuliah',kerjasama:'Beasiswa Subsidi',internal:'UTDI',eksternal:'Non-UTDI',bulanan:'Bulanan',semesteran:'Semesteran',lunas:'Sekaligus',hasil:'Sesuai hasil KIP',tahunan:'Tahunan','-':'—'};
export function kemungkinanMatriks(prodi:ProdiMatriks,tersedia:BarisMatriks[]){
 const map=new Map<string,BarisMatriks>();
 for(const jalur of ['non_rpl','rpl'])
  for(const kelas of prodi.jenjang==='S2'?['-']:['reguler','karyawan'])
   for(const dana of prodi.jenjang==='S2'?['mandiri']:['mandiri','kip','kerjasama'])
    for(const asal of jalur==='rpl'?['internal','eksternal']:['-'])
     for(const bayar of dana==='kip'?['hasil']:['bulanan','semesteran','lunas']){
      const kode=prodi.kode,kunci=[kode,jalur,kelas,dana,asal,bayar].join('|');
      map.set(kunci,{kode,jalur,kelas,dana,asal,bayar,paket_id:null,kunci,buka:false});
     }
 for(const row of tersedia)map.set(row.kunci,row);
 return [...map.values()];
}
