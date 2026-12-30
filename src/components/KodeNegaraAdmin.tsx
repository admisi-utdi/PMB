'use client';
import {useOrbitBusy} from '@/components/OrbitDot';

import {useEffect,useMemo,useState,type FormEvent} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {Pencil} from 'lucide-react';
import {MenuAksi} from './MenuAksi';
import {useToast} from './Toast';

type Negara={kode:string;nama:string;awalan:string;aktif:boolean};
const kosong:Negara={kode:'',nama:'',awalan:'+',aktif:true};

export function KodeNegaraAdmin(){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]);
 const [daftar,setDaftar]=useState<Negara[]>([]),[pilihan,setPilihan]=useState<Negara>(kosong);
 const [baru,setBaru]=useState(true),[muat,setMuat]=useState(true),[sibuk,setSibuk]=useOrbitBusy('Menyimpan kode negara…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 async function ambil(){const {data,error}=await db.from('kode_negara_whatsapp').select('kode,nama,awalan,aktif').order('nama');if(error)throw Error(error.message);setDaftar(data??[])}
 useEffect(()=>{let hidup=true;void db.from('kode_negara_whatsapp').select('kode,nama,awalan,aktif').order('nama').then(({data,error})=>{if(!hidup)return;if(error)setGalat(error.message);else setDaftar(data??[]);setMuat(false)});return()=>{hidup=false}},[db]);
 function ubah<K extends keyof Negara>(kolom:K,nilai:Negara[K]){setPilihan(sebelum=>({...sebelum,[kolom]:nilai}));setPesan('')}
 async function simpan(event:FormEvent<HTMLFormElement>){
  event.preventDefault();setGalat('');setPesan('');
  const isi={...pilihan,kode:pilihan.kode.trim().toUpperCase(),nama:pilihan.nama.trim(),awalan:pilihan.awalan.trim()};
  if(!/^[A-Z_]{2,10}$/.test(isi.kode)||!/^\+[1-9][0-9]{0,3}$/.test(isi.awalan)||isi.nama.length<2){setGalat('Periksa kode, nama negara, dan awalan telepon. Contoh: TL, Timor-Leste, +670.');return}
  setSibuk(true);
  let tersimpan=false;
  try{
   const hasil=baru?await db.from('kode_negara_whatsapp').insert(isi):await db.from('kode_negara_whatsapp').update({nama:isi.nama,awalan:isi.awalan,aktif:isi.aktif}).eq('kode',isi.kode);
   if(hasil.error)throw Error(hasil.error.message);
   tersimpan=true;
   await ambil();setPilihan(isi);setBaru(false);setPesan('Daftar pada formulir akun langsung mengikuti perubahan ini.');
   toast('sukses','Kode negara tersimpan.');
  }catch(e){
   setGalat(e instanceof Error?e.message:tersimpan?'Daftar belum dapat dimuat ulang.':'Perubahan belum tersimpan.');
   if(tersimpan)toast('info','Kode negara tersimpan. Muat ulang untuk melihat daftar terbaru.');
   else toast('galat','Kode negara belum tersimpan.');
  }finally{setSibuk(false)}
 }
 return <main className="v2-main"><h1>Kode negara WhatsApp</h1><p>Pilih kode negara yang tersedia saat calon membuat akun. Nomor tersimpan lengkap dengan awalan internasional.</p>
  <section className="v2-panel"><div className="v2-toolbar"><h2>Daftar negara</h2><button type="button" onClick={()=>{setBaru(true);setPilihan(kosong);setGalat('');setPesan('')}}>+ Tambah negara</button></div>
   {muat?<p>Memuat daftar…</p>:<div className="v2-scroll"><table className="portal-responsive-table" role="table" aria-label="Kode negara WhatsApp"><thead role="rowgroup"><tr role="row"><th role="columnheader">Negara</th><th role="columnheader">Kode</th><th role="columnheader">Awalan</th><th role="columnheader">Status</th><th role="columnheader" className="portal-aksi-ringkas">Aksi</th></tr></thead><tbody role="rowgroup">{daftar.map(item=><tr role="row" key={item.kode}><th role="rowheader" data-label="Negara" className="portal-table-name">{item.nama}</th><td role="cell" data-label="Kode">{item.kode}</td><td role="cell" data-label="Awalan">{item.awalan}</td><td role="cell" data-label="Status">{item.aktif?'Aktif':'Nonaktif'}</td><td role="cell" data-label="Aksi" className="portal-table-action">
    <MenuAksi label={'Aksi '+item.nama} items={[
     {label:'Edit kode negara '+item.nama,icon:Pencil,disabled:sibuk,onSelect:()=>{setPilihan(item);setBaru(false);setGalat('');setPesan('')}},
    ]}/>
   </td></tr>)}</tbody></table></div>}
  </section>
  <section className="v2-panel"><h2>{baru?'Tambah kode negara':`Edit ${pilihan.nama}`}</h2><form onSubmit={e=>void simpan(e)}><div className="v2-form">
   <label>Kode singkat<input required maxLength={10} pattern="[A-Za-z_]{2,10}" disabled={!baru||sibuk} value={pilihan.kode} onChange={e=>ubah('kode',e.target.value.toUpperCase())} placeholder="TL"/></label>
   <label>Nama negara<input required minLength={2} maxLength={80} disabled={sibuk} value={pilihan.nama} onChange={e=>ubah('nama',e.target.value)} placeholder="Timor-Leste"/></label>
   <label>Kode telepon<input required pattern="\+[1-9][0-9]{0,3}" disabled={sibuk} value={pilihan.awalan} onChange={e=>ubah('awalan',e.target.value)} placeholder="+670"/></label>
   <label>Status<select disabled={sibuk} value={pilihan.aktif?'aktif':'nonaktif'} onChange={e=>ubah('aktif',e.target.value==='aktif')}><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option></select></label>
  </div><div className="v2-editor-actions"><button className="v2-primary" disabled={sibuk}>{sibuk?'Menyimpan…':'Simpan kode negara'}</button><button type="button" disabled={sibuk} onClick={()=>{setPilihan(baru?kosong:daftar.find(x=>x.kode===pilihan.kode)??kosong);setGalat('');setPesan('')}}>Batal</button></div></form>
  {galat&&<div className="v2-error" role="alert">{galat}</div>}{pesan&&<div className="v2-success" role="status">{pesan}</div>}</section>
 </main>;
}
