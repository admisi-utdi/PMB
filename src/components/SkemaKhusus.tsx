'use client';
import {useOrbitBusy} from '@/components/OrbitDot';

import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {InputRupiah,formatNominal} from './InputRupiah';

type Skema={id:string;nama:string;per_bulan:number;bulan_semester_1:number;lama_bulan:number;keterangan:string;aktif:boolean};
const kosong:Skema={id:'',nama:'',per_bulan:300000,bulan_semester_1:6,lama_bulan:48,keterangan:'',aktif:true};
const rp=(n:number)=>'Rp'+formatNominal(n);

export function SkemaKhusus(){
 const db=useMemo(()=>createPmbClient(),[]);
 const [skema,setSkema]=useState<Skema[]>([]);
 const [form,setForm]=useState<Skema>(kosong);
 const [edit,setEdit]=useState(false);
 const [berubah,setBerubah]=useState(false);
 const [sibuk,setSibuk]=useOrbitBusy('Menyimpan skema khusus…');
 const [pesan,setPesan]=useState('');
 const [galat,setGalat]=useState('');

 async function muat(){
  const {data,error}=await db.from('skema_biaya_khusus').select('*').order('dibuat_pada',{ascending:false});
  if(error)throw Error(error.message);
  setSkema(data??[]);
 }
 useEffect(()=>{void muat().catch(e=>setGalat(e.message))},[db]);
 async function aksi(fn:()=>Promise<void>){
  setSibuk(true);setGalat('');setPesan('');
  try{await fn()}catch(e){setGalat(e instanceof Error?e.message:String(e))}
  finally{setSibuk(false)}
 }
 function ubah(p:Partial<Skema>){setForm({...form,...p});setBerubah(true)}
 function pindah(next:Skema){
  if(berubah&&!window.confirm('Batalkan isian skema yang belum disimpan?'))return;
  setForm(next);setEdit(!next.id);setBerubah(false);
 }

 return <>
  <h2>Skema biaya khusus</h2>
  <p>Paket bulanan menggantikan seluruh IPI, SPP tetap, dan biaya SKS. Biaya pendaftaran tetap terpisah. Di sini admin hanya menyiapkan skemanya.</p>
  {galat&&<div className="v2-error" role="alert">{galat}</div>}
  {pesan&&<div className="v2-success" role="status">{pesan}</div>}
  <div className="v2-toolbar">
   <label>Skema tersimpan
    <select value={form.id} disabled={sibuk} onChange={e=>pindah(skema.find(s=>s.id===e.target.value)??kosong)}>
     <option value="">Skema baru</option>
     {skema.map(s=><option key={s.id} value={s.id}>{s.nama}{!s.aktif?' · nonaktif':''}</option>)}
    </select>
   </label>
   <button disabled={sibuk} onClick={()=>pindah(kosong)}>+ Skema baru</button>
   {!edit&&<button disabled={sibuk} onClick={()=>setEdit(true)}>Edit skema</button>}
  </div>
  <div className="v2-form">
   <label>Nama skema<input disabled={!edit||sibuk} value={form.nama} onChange={e=>ubah({nama:e.target.value})}/></label>
   <label>Biaya kuliah / bulan<InputRupiah label="Biaya skema per bulan" nilai={form.per_bulan} disabled={!edit||sibuk} ubah={n=>ubah({per_bulan:n??0})}/></label>
   <label>Jumlah bulan semester 1<input type="number" min="1" max="12" disabled={!edit||sibuk} value={form.bulan_semester_1} onChange={e=>ubah({bulan_semester_1:Number(e.target.value)})}/></label>
   <label>Total bulan pembayaran<input type="number" min="1" max="120" disabled={!edit||sibuk} value={form.lama_bulan} onChange={e=>ubah({lama_bulan:Number(e.target.value)})}/></label>
   <label>Keterangan<input disabled={!edit||sibuk} value={form.keterangan} onChange={e=>ubah({keterangan:e.target.value})}/></label>
   <label className="v2-check"><input type="checkbox" disabled={!edit||sibuk} checked={form.aktif} onChange={e=>ubah({aktif:e.target.checked})}/>Dapat ditetapkan untuk pendaftar</label>
  </div>
  <p>Semester 1: <b>{rp(form.per_bulan*form.bulan_semester_1)}</b> · Total {form.lama_bulan} bulan: <b>{rp(form.per_bulan*form.lama_bulan)}</b></p>
  <p className="v2-note">Jumlah bulan adalah pengaturan skema, bukan penetapan masa studi. Perubahan templat tidak mengubah skema yang sudah diberikan kepada pendaftar.</p>
  <div className="v2-skema-actions"><button disabled={!edit||!berubah||sibuk} onClick={()=>void aksi(async()=>{
   const {data,error}=await db.rpc('simpan_skema_khusus',{p_id:form.id||null,p_nama:form.nama,p_bulanan:form.per_bulan,p_bulan_semester:form.bulan_semester_1,p_lama:form.lama_bulan,p_keterangan:form.keterangan,p_aktif:form.aktif});
   if(error)throw Error(error.message);
   setForm({...form,id:data});setEdit(false);setBerubah(false);await muat();
   setPesan('Skema tersimpan. Belum diterapkan pada pendaftar.');
  })}>Simpan skema</button><button type="button" disabled={sibuk||!edit} onClick={()=>{setForm(skema.find(x=>x.id===form.id)??kosong);setEdit(false);setBerubah(false);setPesan('')}}>Batal</button></div>
 </>;
}
