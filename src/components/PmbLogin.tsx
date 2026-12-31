'use client';
import {useOrbitBusy} from '@/components/OrbitDot';

import {useMemo,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {tujuanPortal} from '@/lib/tujuan-portal';
import {createPmbClient,supabaseConfigured} from '@/lib/supabase';

export function PmbLogin(){
 const db=useMemo(()=>supabaseConfigured()?createPmbClient():null,[]);
 const [email,setEmail]=useState(''),[password,setPassword]=useState('');
 const [showPassword,setShowPassword]=useState(false),[busy,setBusy]=useOrbitBusy('Memproses masuk…'),[error,setError]=useState('');
 const [credentialError,setCredentialError]=useState(false),[errorVersion,setErrorVersion]=useState(0);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!db||busy)return;setBusy(true);setError('');setCredentialError(false);
  try{
   const result=await db.auth.signInWithPassword({email:email.trim(),password});
   if(result.error){setCredentialError(true);setErrorVersion(v=>v+1);throw Error('Email atau kata sandi belum sesuai, atau permintaan dibatasi. Coba lagi beberapa saat.')}
   const {data:profile,error:roleError}=await db.from('pengguna').select('peran,aktif').eq('id',result.data.user.id).single();
   if(roleError){await db.auth.signOut();throw Error('Akun belum dapat diperiksa. Silakan masuk kembali.')}
   setPassword('');
   if(!profile?.aktif){await db.auth.signOut();throw Error('Akses akun dinonaktifkan. Hubungi admin PMB.')}
   window.location.replace(tujuanPortal(profile.peran));
  }catch(cause){setError(cause instanceof Error?cause.message:'Akun belum dapat diakses. Coba lagi.')}
  finally{setBusy(false)}
 }
 return <main className="login-page"><Link href="/" className="login-back">← Kembali ke PMB UTDI</Link><div className="login-layout">
  <div className="login-story"><span>UTDI.</span><h1>Ruang untuk<br/>langkah berikutnya.</h1><p>Masuk untuk melanjutkan pendaftaran dan memantau status.</p></div>
  <form onSubmit={e=>void submit(e)}><span className="login-kicker">AKUN PMB UTDI</span><h2>Masuk ke akun PMB</h2><p>Gunakan email dan kata sandi yang sudah kamu daftarkan.</p>
   <label>Email<input type="email" required autoComplete="email" value={email} onChange={e=>{setEmail(e.target.value);setCredentialError(false);setError('')}}/></label>
   <label htmlFor="pmb-password">Kata sandi</label><div className="login-password-field"><input id="pmb-password" type={showPassword?'text':'password'} required autoComplete="current-password" aria-invalid={credentialError} aria-describedby={credentialError?'pmb-login-error':undefined} value={password} onChange={e=>{setPassword(e.target.value);setCredentialError(false);setError('')}}/><button type="button" aria-label={showPassword?'Sembunyikan kata sandi':'Tampilkan kata sandi'} aria-pressed={showPassword} onClick={()=>setShowPassword(!showPassword)}>{showPassword?'Sembunyikan':'Tampilkan'}</button></div>
   {credentialError&&error&&<p key={errorVersion} id="pmb-login-error" className="login-inline-error" role="alert">{error}</p>}
   <button className="pmb-primary" disabled={busy||!db}>{busy?'Memproses…':'Masuk →'}</button>
   <p className="login-switch"><Link href="/lupa-kata-sandi">Lupa kata sandi?</Link></p>
   <p className="login-switch">Belum punya akun? <Link href="/buat-akun">Buat akun baru</Link></p>
   {!db&&<div className="desk-error">Koneksi Supabase belum dikonfigurasi.</div>}{error&&!credentialError&&<div className="desk-error" role="alert">{error}</div>}
  </form></div></main>
}
