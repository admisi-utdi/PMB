'use client';
import {useEffect,useMemo,useState} from 'react';
import {PemilihWaktu} from '@/components/PemilihWaktu';
import {createPmbClient} from '@/lib/supabase';
type Config={aktif:boolean;akun:boolean;registrasi:boolean;rekap:boolean;jam:string;channel:string};
export default function Page(){
 const db=useMemo(createPmbClient,[]),[cfg,setCfg]=useState<Config|null>(null),[pesan,setPesan]=useState(''),[sibuk,setSibuk]=useState(false);
 useEffect(()=>{void db.from('pengaturan_telegram_pmb').select('aktif,akun,registrasi,rekap,jam,channel').eq('id',1).single().then(({data,error})=>{if(error)setPesan('Pengaturan belum tersedia.');else setCfg(data);});},[db]);
 async function aksi(tes:boolean){
  if(!cfg)return;setSibuk(true);setPesan('');
  try{
   if(tes){
    const {data}=await db.auth.getSession();
    const r=await fetch('/api/admin/telegram',{method:'POST',headers:{Authorization:'Bearer '+data.session?.access_token}});
    const body=await r.json();setPesan([body.pesan,body.contoh].filter(Boolean).join('\n'));
   }else{
    const {error}=await db.from('pengaturan_telegram_pmb').update(cfg).eq('id',1).select('id').single();
    if(error)throw error;setPesan('Pengaturan tersimpan.');
   }
  }catch{setPesan('Tindakan belum berhasil. Periksa akses dan konfigurasi server.');}finally{setSibuk(false);}
 }
 return <main className="v2-main"><h1>Telegram Notification Center</h1><section className="v2-panel">
 {cfg&&<form className="v2-form" onSubmit={e=>{e.preventDefault();void aksi(false);}}>
 {([['aktif','Aktifkan notifikasi Telegram'],['akun','Akun baru'],['registrasi','Registrasi lunas'],['rekap','Rekap harian PMB']] as const).map(([k,label])=><label key={k}><input type="checkbox" checked={cfg[k]} onChange={e=>setCfg({...cfg,[k]:e.target.checked})}/> {label}</label>)}
 <label>Jam rekap (WIB)<PemilihWaktu type="time" required value={cfg.jam.slice(0,5)} onChange={e=>setCfg({...cfg,jam:e.target.value})}/></label>
 <label>ID channel privat<input required pattern="-100[0-9]{5,18}" value={cfg.channel} onChange={e=>setCfg({...cfg,channel:e.target.value})}/><small>Harus cocok dengan channel yang diizinkan di server.</small></label>
 <div className="v2-toolbar"><button disabled={sibuk}>Simpan pengaturan</button><button disabled={sibuk} type="button" onClick={()=>void aksi(true)}>Tes notifikasi dengan data dummy</button></div><small>Tes menggunakan channel yang sudah disimpan. Jika bot belum dikonfigurasi, contoh pesan ditampilkan di sini.</small></form>}
 {pesan&&<p role="status" style={{whiteSpace:'pre-line'}}>{pesan}</p>}</section></main>;
}
