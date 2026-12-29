'use client';
import {useOrbitBusy} from '@/components/OrbitDot';

import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {createPmbClient,supabaseConfigured} from '@/lib/supabase';

export function PmbResetPassword(){
 const db=useMemo(()=>supabaseConfigured()?createPmbClient():null,[]);
 const pemulihan=useRef<Promise<boolean>|null>(null);
 const [nonce,setNonce]=useState(''),[reauth,setReauth]=useState(false);
 const [siap,setSiap]=useState(false),[memeriksa,setMemeriksa]=useState(true),[sandi,setSandi]=useState(''),[ulangi,setUlangi]=useState('');
 const [tampil,setTampil]=useState(false),[tampilUlangi,setTampilUlangi]=useState(false),[sibuk,setSibuk]=useOrbitBusy('Menyimpan sandi baru…'),[selesai,setSelesai]=useState(false),[galat,setGalat]=useState('');
 useEffect(()=>{if(!db){setMemeriksa(false);return}let hidup=true;
  const fragment=new URLSearchParams(window.location.hash.slice(1)),token=fragment.get('token_hash');
  if(token&&!pemulihan.current){
   window.history.replaceState(null,'',window.location.pathname);
   pemulihan.current=db.auth.verifyOtp({token_hash:token,type:'recovery'}).then(({data,error})=>!error&&!!data.session).catch(()=>false);
  }
  if(pemulihan.current){
   void pemulihan.current.then(berhasil=>{if(hidup){setSiap(berhasil);setMemeriksa(false)}});
   return()=>{hidup=false};
  }
  const {data:{subscription}}=db.auth.onAuthStateChange((event,session)=>{if(!hidup)return;if(event==='PASSWORD_RECOVERY'||event==='SIGNED_IN'){setSiap(Boolean(session));setMemeriksa(false)}});
  void db.auth.getSession().then(({data,error})=>{if(!hidup)return;if(error)setGalat(error.message);setSiap(Boolean(data.session));setMemeriksa(false)});
  return()=>{hidup=false;subscription.unsubscribe()};
 },[db]);
 async function simpan(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!db||!siap||sibuk)return;setGalat('');
  if(sandi!==ulangi){setGalat('Ulangi kata sandi harus sama.');return}
  if(!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(sandi)){setGalat('Kata sandi minimal 8 karakter dan memuat huruf besar, huruf kecil, angka, serta simbol.');return}
  setSibuk(true);
  try{const {error}=await db.auth.updateUser({password:sandi,...(nonce?{nonce}:{} )});if(error)throw error;setSandi('');setUlangi('');setSelesai(true)}
  catch(cause){
   const code=(cause as {code?:string}).code;
   if(code==='reauthentication_needed'||code==='reauthentication_not_valid'){
    setReauth(true);const {error}=await db.auth.reauthenticate();setGalat(error?'Kode konfirmasi belum dapat dikirim. Coba lagi.':'Periksa email untuk kode konfirmasi, lalu simpan kembali.');
   }else setGalat('Kata sandi belum dapat diubah. Periksa ketentuan sandi dan coba lagi.');
  }
  finally{setSibuk(false)}
 }
 return <main className="login-page"><Link href="/masuk" className="login-back">← Kembali ke Masuk</Link><div className="login-layout">
  <div className="login-story"><span>UTDI.</span><h1>Buat kata sandi<br/>baru.</h1><p>Gunakan kata sandi yang berbeda dari sebelumnya untuk akun PMB.</p></div>
  {selesai?<div className="signup-confirmation"><span className="login-kicker">KATA SANDI DIPERBARUI</span><h2>Berhasil diubah</h2><p>Silakan masuk memakai kata sandi baru.</p><Link href="/masuk" className="pmb-primary">Masuk ke akun →</Link></div>
  :<form onSubmit={e=>void simpan(e)}><span className="login-kicker">PEMULIHAN AKUN</span><h2>Atur ulang kata sandi</h2><p>{memeriksa?'Memeriksa tautan pemulihan…':siap?'Isi dan konfirmasi kata sandi baru.':'Tautan pemulihan tidak valid atau sudah kedaluwarsa.'}</p>
   {siap&&<>{reauth&&<label>Kode konfirmasi email<input autoComplete="one-time-code" inputMode="numeric" value={nonce} onChange={e=>setNonce(e.target.value)}/></label>}<label>Kata sandi baru <span className="signup-wajib" aria-label="wajib">*</span><div className="login-password-field"><input required minLength={8} type={tampil?'text':'password'} autoComplete="new-password" value={sandi} onChange={e=>setSandi(e.target.value)}/><button type="button" onClick={()=>setTampil(!tampil)}>{tampil?'Sembunyikan':'Tampilkan'}</button></div></label>
   <label>Ulangi kata sandi baru <span className="signup-wajib" aria-label="wajib">*</span><div className="login-password-field"><input required minLength={8} type={tampilUlangi?'text':'password'} autoComplete="new-password" value={ulangi} onChange={e=>setUlangi(e.target.value)}/><button type="button" onClick={()=>setTampilUlangi(!tampilUlangi)}>{tampilUlangi?'Sembunyikan':'Tampilkan'}</button></div></label>
   <button className="pmb-primary" disabled={sibuk||!db}>{sibuk?'Menyimpan…':'Simpan kata sandi baru →'}</button></>}
   {!memeriksa&&!siap&&<p className="login-switch"><Link href="/lupa-kata-sandi">Kirim tautan baru</Link></p>}
   {galat&&<div className="desk-error" role="alert">{galat}</div>}
  </form>}
 </div></main>
}
