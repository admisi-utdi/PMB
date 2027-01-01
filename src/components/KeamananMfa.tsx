 'use client';
import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {usePathname} from 'next/navigation';
import {TriangleAlert} from 'lucide-react';
import {createPmbClient} from '@/lib/supabase';
import styles from './KeamananMfa.module.css';

export function KeamananMfa({selesai}:{selesai?:()=>void}){
 const db=useMemo(createPmbClient,[]);
 const [factor,setFactor]=useState(''),[qr,setQr]=useState(''),[secret,setSecret]=useState(''),[code,setCode]=useState('');
 const [verified,setVerified]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[ready,setReady]=useState(false);
 useEffect(()=>{let alive=true;void db.auth.mfa.listFactors().then(({data,error})=>{if(!alive)return;if(error){setError('Pengamanan akun belum dapat dimuat.');setReady(true);return}const f=data.totp.find(x=>x.status==='verified');if(f){setFactor(f.id);setVerified(true)}setReady(true)});return()=>{alive=false}},[db]);
 async function mulai(){if(busy)return;setBusy(true);setError('');try{
  const {data:all,error:listError}=await db.auth.mfa.listFactors();if(listError)throw listError;
  for(const f of all.all.filter(x=>x.factor_type==='totp'&&x.status==='unverified')){const {error}=await db.auth.mfa.unenroll({factorId:f.id});if(error)throw error}
  const {data,error}=await db.auth.mfa.enroll({factorType:'totp',friendlyName:'PMB UTDI',issuer:'PMB UTDI'});if(error)throw error;
  setFactor(data.id);setQr(data.totp.qr_code);setSecret(data.totp.secret);
 }catch{setError('Autentikator belum dapat disiapkan. Coba lagi.')}finally{setBusy(false)}}
 async function konfirmasi(){if(busy||!/^\d{6}$/.test(code))return;setBusy(true);setError('');try{
  const {error}=await db.auth.mfa.challengeAndVerify({factorId:factor,code});if(error)throw error;
  setQr('');setSecret('');setCode('');setVerified(true);
  if(selesai)selesai();else window.location.reload();
 }catch{setError('Kode belum sesuai atau kedaluwarsa. Gunakan kode terbaru dari aplikasi autentikator.')}finally{setBusy(false)}}
 return <section className="v2-panel keamanan-mfa" aria-label="Keamanan login"><h2>Verifikasi dua langkah</h2>
 <p>{verified?'Masukkan kode dari aplikasi autentikator untuk memverifikasi sesi petugas.':'Lindungi akun petugas dengan Google Authenticator, Microsoft Authenticator, atau aplikasi TOTP lainnya. Akses lama tetap tersedia sampai kode pertama berhasil diverifikasi.'}</p>
 {!ready?<p>Memeriksa pengamanan akun…</p>:!factor?<button className="v2-primary" disabled={busy} onClick={()=>void mulai()}>Siapkan autentikator</button>:<>
 {qr&&<><p>Pindai QR ini di aplikasi autentikator. Simpan kunci penyiapan di tempat pribadi yang aman untuk pemulihan. Jangan bagikan QR atau kunci ini.</p><img className="mfa-qr" src={qr} width="220" height="220" alt="QR penyiapan autentikator pribadi"/><details><summary>Kunci penyiapan manual</summary><code className="mfa-secret">{secret}</code></details></>}
 <label>Kode autentikator<input inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,''))}/></label>
 <button className="v2-primary" disabled={busy||code.length!==6} onClick={()=>void konfirmasi()}>{busy?'Memverifikasi…':'Verifikasi kode'}</button>
 </>}
 <p className="mfa-recovery">Kehilangan autentikator? Gunakan cadangan aplikasi/kunci penyiapan pribadi. Jika tidak tersedia, minta pemilik proyek Supabase memulihkan faktor setelah identitas diperiksa. Reset sandi saja tidak menonaktifkan MFA.</p>
 {error&&<p role="alert" className="v2-error">{error}</p>}</section>;
}

export function GerbangMfa({children,role}:{children:ReactNode;role:string}){
 const halaman=usePathname();
 const [reminder,setReminder]=useState(false);
 const db=useMemo(createPmbClient,[]),[state,setState]=useState<'loading'|'ready'|'challenge'|'error'>('loading');
 useEffect(()=>{let active=true;if(role==='calon'){setState('ready');return}
 void (async()=>{
  if(role==='kaprodi'){
   const {data,error}=await db.rpc('rpl_mfa_kaprodi_wajib');
   if(error){if(active)setState('error');return}
   if(data===false){if(active){setReminder(false);setState('ready')}return}
  }
  const {data,error}=await db.auth.mfa.getAuthenticatorAssuranceLevel();
  if(active){setReminder(!error&&data.nextLevel!=='aal2');setState(error?'error':data.currentLevel!=='aal2'&&(data.nextLevel==='aal2'||role==='kaprodi')?'challenge':'ready')}
 })().catch(()=>{if(active)setState('error')});return()=>{active=false};
 },[db,role]);
 if(state==='loading')return <p>Memeriksa keamanan sesi…</p>;
 if(state==='error')return <section className="v2-panel"><p role="alert">Keamanan sesi belum dapat diperiksa.</p><button onClick={()=>window.location.reload()}>Coba lagi</button></section>;
 if(state==='challenge')return <KeamananMfa selesai={()=>window.location.reload()}/>;
 if(reminder&&role==='admin'&&halaman==='/admin/dashboard')return <>
  <aside className={styles.pengingat} aria-label="Keamanan akun">
   <TriangleAlert size={17} aria-hidden="true"/>
   <span><strong>Verifikasi dua langkah belum aktif.</strong> Aktifkan autentikator di Akun untuk meningkatkan keamanan.</span>
   <a href="/admin/akun" aria-label="Aktifkan verifikasi dua langkah">Aktifkan</a>
  </aside>
  {children}
 </>;
 return <>{reminder&&<p className="v2-info">Amankan akun petugas dengan verifikasi dua langkah. <a href={role==='admin'?'/admin/akun':role==='kaprodi'?'/kaprodi/akun':role==='pengelola_rpl'?'/pengelola-rpl/akun':'/operator/akun'}>Siapkan autentikator di Akun saya</a>.</p>}{children}</>;
}

