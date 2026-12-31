'use client';
import {LabelIsian} from './LabelIsian';

import {KELAS_PMB} from '@/lib/kelas-pmb';
import {labelJalurPmb,labelPembiayaanPmb,type JenjangPmb,type OpsiPendaftaran} from '@/lib/pilihan-pendaftaran';

type Props={
 opsi:OpsiPendaftaran[];jenjang:JenjangPmb;pilihan:OpsiPendaftaran|null;
 jenisTerkunci?:boolean;
 ubahJenjang:(value:JenjangPmb)=>void;ubahProdi:(kode:string)=>void;ubahPilihan:(opsi:OpsiPendaftaran)=>void;
};

export function PilihanPendaftaran({opsi,jenjang,pilihan,ubahJenjang,ubahProdi,ubahPilihan,jenisTerkunci=false}:Props){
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
  {!jenisTerkunci&&<LabelIsian petunjuk="S1 untuk lulusan SMA/sederajat; S2 untuk lulusan S1/setara.">Jenjang<select value={jenjang} onChange={e=>ubahJenjang(e.target.value as JenjangPmb)}>
   <option value="S1" disabled={!opsi.some(o=>o.jenjang==='S1')}>S1 (Sarjana)</option>
   <option value="S2" disabled={!opsi.some(o=>o.jenjang==='S2')}>S2 (Magister)</option>
  </select></LabelIsian>}
  <LabelIsian petunjuk="Jurusan yang ingin kamu pelajari di UTDI.">{pilihan?.pembiayaan==='kip'?'Program studi pilihan 1':'Program studi'}<select value={kode} onChange={e=>ubahProdi(e.target.value)}>
   <option value="">Pilih program studi</option>
   {daftarProdi.map(p=><option key={p.kode} value={p.kode}>{p.nama}</option>)}
  </select></LabelIsian>
  {pilihan&&<>
   {!jenisTerkunci&&<LabelIsian petunjuk="RPL mengakui pembelajaran/pengalaman melalui asesmen; Non-RPL tanpa pengakuan tersebut.">Jalur masuk<select value={pilihan.jalur} onChange={e=>{
    const tersedia=padaProdi.filter(o=>o.jalur===e.target.value);
    const tujuan=tersedia.find(o=>o.kelas===pilihan.kelas&&o.pembiayaan===pilihan.pembiayaan)??tersedia[0];
    if(tujuan)ubahPilihan(tujuan);
   }}>{daftarJalur.map(j=><option key={j} value={j}>{labelJalurPmb[j]}</option>)}</select></LabelIsian>}
   {jenjang==='S1'&&<LabelIsian petunjuk="Pagi/Reguler atau Karyawan (malam), sesuai kelas yang dibuka.">Kelas kuliah<select value={pilihan.kelas??''} onChange={e=>{
    const tersedia=padaJalur.filter(o=>o.kelas===e.target.value);
    const tujuan=tersedia.find(o=>o.pembiayaan===pilihan.pembiayaan)??tersedia[0];
    if(tujuan)ubahPilihan(tujuan);
   }}>{daftarKelas.map(k=><option key={k} value={k}>{KELAS_PMB[k]}</option>)}</select></LabelIsian>}
   <LabelIsian petunjuk="Mandiri atau pengajuan bantuan KIP/Beasiswa Subsidi yang tersedia.">Pembiayaan<select value={pilihan.pembiayaan} onChange={e=>{
    const tujuan=padaKelas.find(o=>o.pembiayaan===e.target.value);
    if(tujuan)ubahPilihan(tujuan);
   }}>{daftarPembiayaan.map(p=><option key={p} value={p}>{labelPembiayaanPmb[p]}</option>)}</select></LabelIsian>
   {sumberBiaya.length>1&&<LabelIsian petunjuk="Periksa komponen dan jadwal pembayaran pada simulasi.">Pilihan biaya<select value={pilihan.kelompok} onChange={e=>{const o=sumberBiaya.find(o=>o.kelompok===e.target.value);if(o)ubahPilihan(o)}}>{sumberBiaya.map(o=><option key={o.kelompok} value={o.kelompok}>{o.kelompok==='reguler'?'Tarif dasar prodi · Semesteran':'Paket biaya · pilihan pembayaran lain'}</option>)}</select></LabelIsian>}
  </>}
 </>;
}
