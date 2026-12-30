'use client';

import {useState} from 'react';
import type {ProdiMatriks} from '@/lib/matriks-pilihan';
import type {GelombangPaket} from './PaketMatriks';
import type {Paket} from './PengaturanPaket';
import {ConfirmDialog} from './ConfirmDialog';
import {InputRupiah,formatNominal} from './InputRupiah';
import {useOrbitBusy} from './OrbitDot';
import styles from './PaketBelumTarif.module.css';

type Tarif=Pick<Paket,'biaya_daftar'|'biaya_berkala'|'bulan_awal'|'ipi'|'kemahasiswaan'>;
type Props={
 konfigurasi:{id:string;status:string};
 prodi:ProdiMatriks[];
 gelombang:GelombangPaket[];
 paket:Paket[];
 tutup:()=>void;
 simpan:(kode:string|null,tarif:Tarif,sebelum:Paket[])=>Promise<void>;
};
type Tambahan='ipi'|'kemahasiswaan'|'tanpa';
const rp=(n:number)=>'Rp'+formatNominal(n);

function cakupan({paket,konfigurasi,gelombang,prodi}:Props,kode:string){
 const tujuan=prodi.filter(p=>p.jenjang==='S1'&&(!kode||p.kode===kode));
 const sebelum=paket.filter(p=>p.konfigurasi_id===konfigurasi.id&&p.aktif&&p.kelompok==='kip'&&p.program==='KIP'
  &&p.jalur==='non_rpl'&&p.kelas==='reguler'&&p.hasil!=='langsung'&&tujuan.some(t=>t.kode===p.kode_prodi));
 const tarif=new Map<string,{nilai:Tarif;pilihan:string[]}>();
 const masalah:string[]=[];
 for(const p of tujuan)for(const g of gelombang){
  const baris=sebelum.filter(b=>b.kode_prodi===p.kode&&(!b.gelombang_id||b.gelombang_id===g.id));
  const awal=baris.find(b=>b.hasil==='menunggu'),subsidi=baris.find(b=>b.hasil==='tidak_lolos');
  const pilihan=p.kode+' · '+g.nama;
  if(baris.length!==3||!awal||!subsidi||!baris.some(b=>b.hasil==='lolos')||new Set(baris.map(b=>b.cara_kuliah)).size!==1){
   masalah.push(pilihan);
   continue;
  }
  const {biaya_berkala,bulan_awal,ipi,kemahasiswaan}=subsidi;
  const nilai={biaya_daftar:awal.biaya_daftar,biaya_berkala,bulan_awal,ipi,kemahasiswaan};
  const kunci=JSON.stringify(nilai);
  if(!tarif.has(kunci))tarif.set(kunci,{nilai,pilihan:[]});
  tarif.get(kunci)!.pilihan.push(pilihan);
 }
 return {tujuan,sebelum,masalah,tarif:[...tarif.values()]};
}

export default function TarifKipS1(props:Props){
 const [kode,setKode]=useState('');
 const [konfirmasi,setKonfirmasi]=useState(false),[galat,setGalat]=useState('');
 const [sibuk,setSibuk]=useOrbitBusy('Menyimpan tarif KIP…');
 const [isian,setIsian]=useState<Tarif|null>(null);
 const [jenis,setJenis]=useState<Tambahan|null>(null);
 const {tujuan,sebelum,masalah,tarif}=cakupan(props,kode);
 const {gelombang,prodi,konfigurasi,tutup}=props;
 const rancangan=konfigurasi.status==='rancangan';
 const lengkap=tujuan.length>0&&masalah.length===0&&tarif.length>0;
 const v=isian??(tarif.length===1?tarif[0].nilai:{biaya_daftar:0,biaya_berkala:0,bulan_awal:1,ipi:0,kemahasiswaan:0});
 const komponen=jenis??(v.ipi>0?'ipi':v.kemahasiswaan>0?'kemahasiswaan':'tanpa');
 const tambahan=komponen==='tanpa'?0:v[komponen];
 const judul=komponen==='ipi'?'IPI':'Dana kemahasiswaan';
 const spp=v.biaya_berkala*v.bulan_awal;
 const total=spp+tambahan;
 const valid=lengkap&&v.biaya_berkala>0&&(komponen==='tanpa'||tambahan>0)&&Number.isSafeInteger(total+v.biaya_daftar);
 const cakupanLabel=kode?tujuan[0]?.nama:'semua prodi S1 ('+tujuan.length+' prodi)';
 const ubah=(data:Partial<Tarif>)=>{setIsian({...v,...data});setGalat('')};
 function ganti(jenisBaru:Tambahan,satuBulan=false){
  setJenis(jenisBaru);
  ubah({ipi:jenisBaru==='ipi'?v.ipi:0,kemahasiswaan:jenisBaru==='kemahasiswaan'?v.kemahasiswaan:0,...(satuBulan?{bulan_awal:1}:{})});
 }
 async function simpan(){
  if(!rancangan||!valid||sibuk)return;
  setSibuk(true);
  try{await props.simpan(kode||null,v,sebelum)}
  catch(e){setGalat(e instanceof Error?e.message:'Gagal menyimpan tarif. Silakan coba lagi.')}
  finally{setKonfirmasi(false);setSibuk(false)}
 }
 return <section className={'paket-editor '+styles.bulk} aria-label="Tarif KIP S1">
  <div className="paket-editor-head">
   <div><h3>Tarif KIP Kuliah · Semua gelombang</h3><p>S1 reguler (pagi) · Non-RPL. Status buka di Matriks tetap sama.</p></div>
   <button type="button" disabled={sibuk} onClick={tutup}>{rancangan?'Batal':'Tutup'}</button>
  </div>
  <div className={styles.scope}>
   <label>Cakupan tarif<select aria-label="Cakupan tarif KIP" disabled={sibuk} value={kode}
    onChange={e=>{setKode(e.target.value);setIsian(null);setJenis(null);setGalat('')}}>
    <option value="">Terapkan ke semua prodi S1</option>
    {prodi.filter(p=>p.jenjang==='S1').map(p=><option key={p.kode} value={p.kode}>{p.nama}</option>)}
   </select></label>
   <div><strong>{tujuan.length} prodi × {gelombang.length} gelombang</strong><small>{tujuan.map(p=>p.kode).join(' · ')}</small></div>
  </div>
  {!rancangan&&<p className="v2-lock-note">Pilih rancangan atau gunakan Koreksi versi terbit untuk mengubah tarif.</p>}
  {!lengkap?<p className="v2-error" role="alert">Periksa paket Pengajuan, Lolos, dan Tidak lolos. Ketiganya harus aktif, tidak rangkap, dan menggunakan cara kuliah yang sama. {masalah.join(', ')}</p>:<>
   {tarif.length>1&&<div className={styles.locked}>
    <strong>Tarif saat ini berbeda. {rancangan&&'Menyimpan akan menyamakan semua tarif dalam cakupan di atas.'}</strong>
    {tarif.map(({nilai:n,pilihan},idx)=><div key={idx} className={styles.kipShortcut}>
     <div>{pilihan.join(', ')}<small>Daftar {rp(n.biaya_daftar)} · SPP {rp(n.biaya_berkala)}/bulan × {n.bulan_awal} · IPI {rp(n.ipi)} · Kemahasiswaan {rp(n.kemahasiswaan)}</small></div>
     {rancangan&&<button type="button" disabled={sibuk} onClick={()=>{setJenis(null);setIsian(n);setGalat('')}}>Gunakan tarif ini</button>}
    </div>)}
   </div>}
   {(isian||tarif.length===1)&&<>
    <fieldset className="paket-fieldset" disabled={!rancangan||sibuk}>
     <legend>KIP Kuliah</legend>
     <div className={styles.fields}>
      <label>Biaya pendaftaran KIP<InputRupiah label="Biaya pendaftaran KIP" nilai={v.biaya_daftar} ubah={n=>ubah({biaya_daftar:n??0})}/><small>Isi 0 untuk pendaftaran gratis.</small></label>
      <div><strong>Lolos KIP · Rp0</strong><small>Biaya registrasi ditanggung penuh oleh KIP Kuliah.</small></div>
     </div>
    </fieldset>
    <fieldset className="paket-fieldset" disabled={!rancangan||sibuk}>
     <legend>KIP tidak lolos · Tarif subsidi</legend>
     <p>Berlaku setelah Admin menyetujui subsidi. Tarif Mandiri normal tetap mengikuti prodi.</p>
     {rancangan&&<button type="button" onClick={()=>ganti('kemahasiswaan',true)}>Dana kemahasiswaan + 1 bulan SPP</button>}
     <div className={styles.fields}>
      <label>SPP per bulan<InputRupiah label="SPP subsidi per bulan" kosong nilai={v.biaya_berkala||null} ubah={n=>ubah({biaya_berkala:n??0})}/></label>
      <label>SPP pada tagihan pertama<select aria-label="Bulan awal subsidi" value={v.bulan_awal} onChange={e=>ubah({bulan_awal:Number(e.target.value)})}>
       {Array.from({length:12},(_,i)=><option key={i} value={i+1}>{i+1} bulan</option>)}
      </select></label>
      <label>Komponen sekali bayar<select aria-label="Komponen sekali bayar" value={komponen} onChange={e=>ganti(e.target.value as Tambahan)}>
       <option value="tanpa">Tanpa tambahan</option><option value="kemahasiswaan">Dana kemahasiswaan</option><option value="ipi">IPI (termasuk dana kemahasiswaan)</option>
      </select></label>
      {komponen!=='tanpa'&&<label>{judul}<InputRupiah label={judul} kosong nilai={tambahan||null} ubah={n=>ubah({[komponen]:n??0})}/></label>}
     </div>
    </fieldset>
    <div className={styles.locked} role="status">
     <strong>Tagihan pertama subsidi{valid?' · '+rp(total):''}</strong>
     {valid?<><div>SPP {v.bulan_awal} bulan × {rp(v.biaya_berkala)}{komponen!=='tanpa'&&' + '+judul+' '+rp(tambahan)}</div>
      <small>Mulai bulan ke-{v.bulan_awal+1}, SPP {rp(v.biaya_berkala)} per bulan. Biaya pendaftaran terpisah.</small></>:<div>Isi SPP dan nominal komponen yang dipilih dengan angka lebih dari Rp0.</div>}
    </div>
   </>}
   {galat&&<p className="v2-error" role="alert">{galat}</p>}
   {rancangan&&<div className="v2-toolbar">
    <button type="button" className="v2-primary" disabled={!valid||sibuk||!isian} onClick={()=>setKonfirmasi(true)}>Simpan tarif KIP</button>
    <small>Berlaku bagi pendaftar baru setelah rancangan diterbitkan.</small>
   </div>}
  </>}
  <ConfirmDialog open={konfirmasi} title="Simpan tarif KIP di rancangan?" confirmLabel="Simpan di rancangan" busy={sibuk}
   description="Tagihan dan data pendaftar sebelumnya tetap sama." onConfirm={()=>void simpan()} onCancel={()=>setKonfirmasi(false)}>
   <p>Tarif ini akan diterapkan untuk <strong>{cakupanLabel}</strong> di semua gelombang ({gelombang.length}).</p>
   <p>Pendaftaran {rp(v.biaya_daftar)} · Lolos KIP Rp0</p>
   <p>Subsidi {rp(v.biaya_berkala)}/bulan × {v.bulan_awal}{komponen!=='tanpa'?' + '+judul+' '+rp(tambahan):''}. Tagihan pertama <strong>{rp(total)}</strong>.</p>
  </ConfirmDialog>
 </section>;
}
