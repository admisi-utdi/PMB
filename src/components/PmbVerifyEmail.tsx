'use client';
import {useOrbitBusy} from '@/components/OrbitDot';

import {useEffect,useMemo,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {createPmbClient,supabaseConfigured} from '@/lib/supabase';

const alamatValid=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function PmbVerifyEmail(){
 const db=useMemo(()=>supabaseConfigured()?createPmbClient():null,[]);
 const [email,setEmail]=useState(''),[kode,setKode]=useState(''),[sibuk,setSibuk]=useOrbitBusy('Memverifikasi akun…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 const [waDikirim,setWaDikirim]=useState(false);
 useEffect(()=>{setEmail(window.sessionStorage.getItem('pmb_email_verifikasi')??'');setPesan(window.sessionStorage.getItem('pmb_pengiriman_otp')??'');setWaDikirim(window.sessionStorage.getItem('pmb_wa_kode_dikirim')==='true');window.sessionStorage.removeItem('pmb_pengiriman_otp')},[]);
 async function verifikasi(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!db||sibuk)return;setGalat('');setPesan('');
  const alamat=email.trim().toLowerCase();
  if(!alamatValid.test(alamat)||!/^[0-9]{8}$/.test(kode)){setGalat('Periksa alamat email dan kode delapan angka.');return}
  setSibuk(true);
  try{
   const {data,error}=await db.auth.verifyOtp({email:alamat,token:kode,type:'email'});
   if(error)throw Error(error.message);
   if(!data.session)throw Error('Kode belum dapat memverifikasi akun.');
   window.sessionStorage.removeItem('pmb_email_verifikasi');
   window.sessionStorage.removeItem('pmb_wa_kode_dikirim');
   window.location.assign('/calon');
  }catch(e){setGalat(e instanceof Error?e.message:'Kode belum dapat diverifikasi.')}finally{setSibuk(false)}
 }
 async function kirimUlang(){
  if(!db||sibuk)return;setGalat('');setPesan('');
  const alamat=email.trim().toLowerCase();
  if(!alamatValid.test(alamat)){setGalat('Isi alamat email akun yang hendak diverifikasi.');return}
  setSibuk(true);
  try{const {error}=await db.auth.resend({type:'signup',email:alamat});if(error)throw Error(error.message);setPesan('Kode baru telah dikirim. Periksa kotak masuk dan spam.');}
  catch(e){setGalat(e instanceof Error?e.message:'Kode belum dapat dikirim ulang.')}
  finally{setSibuk(false)}
 }
 return <main className="login-page"><Link href="/" className="login-back">← Kembali ke PMB UTDI</Link><div className="login-layout signup-layout">
  <div className="login-story"><span>UTDI.</span><h1>Verifikasi<br/>emailmu.</h1><p>Satu kode untuk mengaktifkan akun PMB dan melanjutkan pendaftaran.</p></div>
  <form onSubmit={e=>void verifikasi(e)}><span className="login-kicker">VERIFIKASI AKUN</span><h2>{waDikirim?'Masukkan kode dari email atau WhatsApp':'Masukkan kode dari email'}</h2><p>Masukkan seluruh delapan angka kode PMB UTDI. Kode berlaku 10 menit. Jika menggunakan email, periksa juga folder spam.</p>
   <label>Email akun <span className="signup-wajib" aria-label="wajib">*</span><input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="nama@contoh.com"/></label>
   <label>Kode verifikasi <span className="signup-wajib" aria-label="wajib">*</span><input required inputMode="numeric" pattern="[0-9]{8}" maxLength={8} autoComplete="one-time-code" value={kode} onChange={e=>setKode(e.target.value.replace(/\D/g,'').slice(0,8))} placeholder="8 angka"/></label>
   <button className="pmb-primary" disabled={sibuk||!db||kode.length!==8}>{sibuk?'Memverifikasi…':'Verifikasi dan lanjut →'}</button>
   <p className="login-switch">Belum menerima kode? <button type="button" className="login-text-button" disabled={sibuk||!db} onClick={()=>void kirimUlang()}>Kirim ulang</button></p>
   {pesan&&<div className="v2-success" role="status">{pesan}</div>}{galat&&<div className="desk-error" role="alert">{galat}</div>}
   <p className="login-switch">Sudah terverifikasi? <Link href="/masuk">Masuk ke akun</Link></p>
  </form>
 </div></main>
}
