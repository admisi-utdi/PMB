'use client';
import {LabelIsian} from './LabelIsian';

import {KELAS_PMB} from '@/lib/kelas-pmb';
import {labelJalurPmb,labelPembiayaanPmb,type JenjangPmb,type OpsiPendaftaran} from '@/lib/pilihan-pendaftaran';

type Props={
 opsi:OpsiPendaftaran[];jenjang:JenjangPmb;pilihan:OpsiPendaftaran|null;
 ubahJenjang:(value:JenjangPmb)=>void;ubahProdi:(kode:string)=>void;ubahPilihan:(opsi:OpsiPendaftaran)=>void;
};

export function PilihanPendaftaran({opsi,jenjang,pilihan,ubahJenjang,ubahProdi,ubahPilihan}:Props){
 const kode=pilihan?.prodi.kode??'';
 const daftarProdi=[...new Map(opsi.filter(o=>o.jenjang===jenjang).map(o=>[o.prodi.kode,o.prodi])).values()];
 const padaProdi=opsi.filter(o=>o.prodi.kode===kode);
 const daftarJalur=[...new Set(padaProdi.map(o=>o.jalur))];
 const padaJalur=padaProdi.filter(o=>o.jalur===pilihan?.jalur);
 const daftarKelas=[...new Set(padaJalur.map(o=>o.kelas))].filter(x=>x!==null);
 const padaKelas=padaJalur.filter(o=>o.kelas===pilihan?.kelas);
 const daftarPembiayaan=[...new Set(padaKelas.map(o=>o.pembiayaan))];
 const sumberBiaya=[...new Map(padaKelas.filter(o=>o.pembiayaan===pilihan?.pembiayaan).map(o=>[o.kelompok,o])).values()];

 return <>
  <LabelIsian petunjuk="Pilih tingkat pendidikan tujuanmu. S1 (Sarjana) untuk lulusan SMA/sederajat; S2 (Magister) untuk yang telah menyelesaikan S1 atau pendidikan setara sesuai persyaratan.">Jenjang<select value={jenjang} onChange={e=>ubahJenjang(e.target.value as JenjangPmb)}>
   <option value="S1" disabled={!opsi.some(o=>o.jenjang==='S1')}>S1 (Sarjana)</option>
   <option value="S2" disabled={!opsi.some(o=>o.jenjang==='S2')}>S2 (Magister)</option>
  </select></LabelIsian>
  <LabelIsian petunjuk="Program studi (prodi) adalah jurusan yang akan kamu pelajari di UTDI. Pilih sesuai minatmu; untuk KIP, ini menjadi pilihan utama.">{pilihan?.pembiayaan==='kip'?'Program studi pilihan 1':'Program studi'}<select value={kode} onChange={e=>ubahProdi(e.target.value)}>
   <option value="">Pilih program studi</option>
   {daftarProdi.map(p=><option key={p.kode} value={p.kode}>{p.nama}</option>)}
  </select></LabelIsian>
  {pilihan&&<>
   <LabelIsian petunjuk="Non-RPL adalah jalur tanpa pengakuan pembelajaran lampau. RPL (Rekognisi Pembelajaran Lampau) mengajukan pengakuan pendidikan atau pengalaman sebelumnya melalui asesmen.">Jalur masuk<select value={pilihan.jalur} onChange={e=>{
    const tersedia=padaProdi.filter(o=>o.jalur===e.target.value);
    const tujuan=tersedia.find(o=>o.kelas===pilihan.kelas&&o.pembiayaan===pilihan.pembiayaan)??tersedia[0];
    if(tujuan)ubahPilihan(tujuan);
   }}>{daftarJalur.map(j=><option key={j} value={j}>{labelJalurPmb[j]}</option>)}</select></LabelIsian>
   {jenjang==='S1'&&<LabelIsian petunjuk="Pilih kelas Pagi/Reguler atau Karyawan (malam) sesuai waktu kuliah yang kamu butuhkan. Pilihan mengikuti kelas yang dibuka prodi; ini berbeda dari pembiayaan.">Kelas kuliah<select value={pilihan.kelas??''} onChange={e=>{
    const tersedia=padaJalur.filter(o=>o.kelas===e.target.value);
    const tujuan=tersedia.find(o=>o.pembiayaan===pilihan.pembiayaan)??tersedia[0];
    if(tujuan)ubahPilihan(tujuan);
   }}>{daftarKelas.map(k=><option key={k} value={k}>{KELAS_PMB[k]}</option>)}</select></LabelIsian>}
   <LabelIsian petunjuk="Pilih sumber pembiayaan kuliah: Mandiri, KIP Kuliah, atau Beasiswa Subsidi sesuai yang tersedia. Memilih KIP atau beasiswa adalah pengajuan; kelulusan program mengikuti hasil verifikasi.">Pembiayaan<select value={pilihan.pembiayaan} onChange={e=>{
    const tujuan=padaKelas.find(o=>o.pembiayaan===e.target.value);
    if(tujuan)ubahPilihan(tujuan);
   }}>{daftarPembiayaan.map(p=><option key={p} value={p}>{labelPembiayaanPmb[p]}</option>)}</select></LabelIsian>
   {sumberBiaya.length>1&&<LabelIsian petunjuk="Pilih pilihan biaya yang tersedia untuk kombinasi pendaftaranmu. Periksa rincian komponen dan waktu pembayarannya pada simulasi sebelum mengirim.">Pilihan biaya<select value={pilihan.kelompok} onChange={e=>{const o=sumberBiaya.find(o=>o.kelompok===e.target.value);if(o)ubahPilihan(o)}}>{sumberBiaya.map(o=><option key={o.kelompok} value={o.kelompok}>{o.kelompok==='reguler'?'Tarif dasar prodi · Semesteran':'Paket biaya · pilihan pembayaran lain'}</option>)}</select></LabelIsian>}
  </>}
 </>;
}
