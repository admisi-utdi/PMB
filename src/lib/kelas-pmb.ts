export const KELAS_PMB = {
 reguler: 'Reguler (kuliah pagi)',
 karyawan: 'Karyawan (kuliah malam)',
} as const;

export function labelKelasPmb(kelas:string,jenjang?:string){
 if(jenjang==='S2')return 'Tanpa pembagian kelas';
 return kelas==='karyawan'?KELAS_PMB.karyawan:KELAS_PMB.reguler;
}

export function deskripsiKelasPmb(kelas:string){
 return kelas==='karyawan'
  ? 'Kelas Karyawan berarti jadwal kuliah malam dan memerlukan surat keterangan kerja.'
  : 'Kelas Reguler berarti jadwal kuliah pagi.';
}
