// Urutan tampilan pemeriksaan Admin; tidak mengubah konfigurasi persyaratan calon.
const urutan=[
 'kip_pasca_kartu_peserta',
 'kip_pasca_formulir_peserta',
 'kip_pasca_desil',
 'kip_pasca_penghasilan_sktm',
 'kip_pasca_ktp',
 'kip_pasca_kk',
 'kip_pasca_rapor',
 'kip_pasca_ijazah_skl',
 'kip_pasca_prestasi',
 'kip_pasca_rekening_listrik',
 'kip_pasca_pbb',
];

export function peringkatBerkasKip(jenis:string){
 const indeks=urutan.indexOf(jenis);
 return indeks<0?urutan.length:indeks;
}

