'use client';
import {useOrbitBusy} from '@/components/OrbitDot';

import {useEffect,useMemo,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {createPmbClient,supabaseConfigured} from '@/lib/supabase';

export function PmbForgotPassword(){
 const db=useMemo(()=>supabaseConfigured()?createPmbClient():null,[]);
 const [email,setEmail]=useState('');
 const [sibuk,setSibuk]=useOrbitBusy('Mengirim tautan reset sandi…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 useEffect(()=>{setEmail(new URLSearchParams(window.location.search).get('email')??'')},[]);
 async function kirim(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!db||sibuk)return;setSibuk(true);setGalat('');setPesan('');
  try{
   const {error}=await db.auth.resetPasswordForEmail(email.trim().toLowerCase(),{redirectTo:`${window.location.origin}/atur-ulang-sandi`});
   if(error)throw error;
   setPesan('Jika alamat tersebut terdaftar, tautan untuk mengatur ulang kata sandi telah dikirim. Periksa kotak masuk dan spam.');
  }catch(cause){setGalat(cause instanceof Error?cause.message:'Tautan belum dapat dikirim. Coba lagi.')}
  finally{setSibuk(false)}
 }
 return <main className="login-page"><Link href="/masuk" className="login-back">← Kembali ke Masuk</Link><div className="login-layout">
  <div className="login-story"><span>UTDI.</span><h1>Akses akunmu<br/>kembali.</h1><p>Atur ulang kata sandi melalui email yang dipakai saat membuat akun PMB.</p></div>
  <form onSubmit={e=>void kirim(e)}><span className="login-kicker">PEMULIHAN AKUN</span><h2>Lupa kata sandi?</h2><p>Masukkan email akun. Kami akan mengirim tautan untuk membuat kata sandi baru.</p>
   <label>Email akun <span className="signup-wajib" aria-label="wajib">*</span><input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="nama@contoh.com"/></label>
   <button className="pmb-primary" disabled={sibuk||!db}>{sibuk?'Mengirim…':'Kirim tautan pemulihan →'}</button>
   {pesan&&<div className="v2-success" role="status">{pesan}</div>}{galat&&<div className="desk-error" role="alert">{galat}</div>}
   <p className="login-switch">Ingat kata sandi? <Link href="/masuk">Masuk</Link></p>
   <p className="login-switch">Lupa email lama? <Link href="/buat-akun">Buat akun dengan email lain</Link>. Pendaftaran pada akun lama tidak otomatis berpindah.</p>
  </form>
 </div></main>
}
