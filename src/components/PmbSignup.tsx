'use client';
import {useOrbitBusy} from '@/components/OrbitDot';

import {useEffect,useMemo,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {createPmbClient,supabaseConfigured} from '@/lib/supabase';

type Tantangan={id:string;angka_1:number;angka_2:number};
type KodeNegara={kode:string;nama:string;awalan:string};
const formatWa=/^\+[1-9][0-9]{7,14}$/;
const formatEmail=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function PmbSignup(){
 const db=useMemo(()=>supabaseConfigured()?createPmbClient():null,[]);
 const emailOtpAktif=process.env.NEXT_PUBLIC_EMAIL_OTP_ENABLED!=='false';
 const [nama,setNama]=useState(''),[jenisKelamin,setJenisKelamin]=useState(''),[wa,setWa]=useState(''),[email,setEmail]=useState('');
 const [kodeNegara,setKodeNegara]=useState<KodeNegara[]>([]),[negara,setNegara]=useState('ID'),[muatNegara,setMuatNegara]=useState(true);
 const [password,setPassword]=useState(''),[konfirmasi,setKonfirmasi]=useState(''),[tampil,setTampil]=useState(false),[tampilKonfirmasi,setTampilKonfirmasi]=useState(false);
 const [setuju,setSetuju]=useState(false),[tantangan,setTantangan]=useState<Tantangan|null>(null),[jawaban,setJawaban]=useState('');
 const [tahap,setTahap]=useState<'data'|'tautan'>('data'),[sibuk,setSibuk]=useOrbitBusy('Memproses pembuatan akun…'),[galat,setGalat]=useState(''),[emailTerpakai,setEmailTerpakai]=useState(false);
 const [otp,setOtp]=useState({viaServer:false,wa:false});

 async function muatTantangan(){
  if(!db)return;
  const {data,error}=await db.rpc('buat_tantangan_akun_pmb');
  if(error){setGalat('Soal keamanan belum dapat dimuat. Coba beberapa saat lagi.');return}
  setTantangan(data as Tantangan);setJawaban('');
 }
 useEffect(()=>{void muatTantangan()},[db]); // Satu soal baru untuk setiap kunjungan halaman.
 useEffect(()=>{let hidup=true;if(!db)return;void db.from('kode_negara_whatsapp').select('kode,nama,awalan').eq('aktif',true).order('nama').then(({data,error})=>{if(!hidup)return;setMuatNegara(false);if(error){setGalat('Daftar kode negara belum dapat dimuat. Muat ulang halaman ini.');return}setKodeNegara(data??[])});return()=>{hidup=false}},[db]);
 useEffect(()=>{let hidup=true;void fetch('/api/akun/daftar',{cache:'no-store'}).then(res=>res.json()).then(data=>{if(hidup)setOtp({viaServer:data.viaServer===true||data.tersedia===true,wa:data.tersedia===true})}).catch(()=>{});return()=>{hidup=false}},[]);
 const pilihanNegara=kodeNegara.find(item=>item.kode===negara);
 const emailTidakValid=Boolean(email)&&!formatEmail.test(email.trim());
 const waTidakValid=Boolean(wa)&&(!/^[1-9][0-9]*$/.test(wa)||!formatWa.test(`${pilihanNegara?.awalan??''}${wa}`));

 async function buatAkun(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!db||sibuk)return;setGalat('');setEmailTerpakai(false);
  const nomor=`${pilihanNegara?.awalan??''}${wa.trim()}`,alamat=email.trim().toLowerCase();
  if(!pilihanNegara||!formatWa.test(nomor)||!/^[1-9][0-9]*$/.test(wa.trim())){setGalat('Pilih negara dan isi nomor WhatsApp tanpa kode negara atau angka 0 di awal.');return}
  if(!formatEmail.test(alamat)){setGalat('Periksa format email, misalnya nama@contoh.com.');return}
  if(password!==konfirmasi){setGalat('Konfirmasi kata sandi belum sama.');return}
  if(!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/.test(password)){
   setGalat('Kata sandi minimal 8 karakter dan memuat huruf besar, huruf kecil, angka, serta simbol.');return;
  }
  if(!setuju||!tantangan){setGalat('Lengkapi persetujuan dan soal keamanan.');return}
  setSibuk(true);
  try{
   if(otp.viaServer){
    const respons=await fetch('/api/akun/daftar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
     nama:nama.trim(),jenisKelamin,whatsapp:nomor,email:alamat,sandi:password,
     tantanganId:tantangan.id,jawaban:Number(jawaban),setuju,kirimWa:otp.wa,
    })});
    const hasil=await respons.json();
    if(!respons.ok)throw Error(hasil.pesan??'Akun belum dapat dibuat. Coba lagi.');
    setPassword('');setKonfirmasi('');
    window.sessionStorage.setItem('pmb_email_verifikasi',alamat);
    window.sessionStorage.setItem('pmb_wa_kode_dikirim',hasil.waDikirim?'true':'false');
    window.sessionStorage.setItem('pmb_pengiriman_otp',
     hasil.emailDikirim&&hasil.waDikirim?'Kode yang sama telah dikirim ke email dan WhatsApp.':
     hasil.emailDikirim&&hasil.waNonaktif?'Kode telah dikirim ke email.':
     hasil.emailDikirim?'Kode telah dikirim ke email. Pengiriman WhatsApp belum berhasil.':
     hasil.waDikirim?'Kode telah dikirim ke WhatsApp. Pengiriman email belum berhasil.':
     'Akun dibuat, tetapi kode belum terkirim. Gunakan Kirim ulang untuk menerima kode email.');
    window.location.assign('/verifikasi-akun');return;
   }
   const cek=await db.rpc('jawab_tantangan_akun_pmb',{p_id:tantangan.id,p_jawaban:Number(jawaban)});
   if(cek.error||cek.data!==true){await muatTantangan();throw Error('Jawaban penjumlahan belum benar atau sudah kedaluwarsa. Coba soal baru.')}
   const hasil=await db.auth.signUp({email:alamat,password,options:{data:{
    full_name:nama.trim(),jenis_kelamin:jenisKelamin,whatsapp:nomor,
    persetujuan_data:true,sumber_akun:'pmb-web',tantangan_akun_id:tantangan.id,
   }}});
   if(hasil.error)throw hasil.error;
   if(!hasil.data.user||hasil.data.user.identities?.length===0){throw Error('Email ini sudah pernah digunakan. Masuk ke akun atau atur ulang kata sandi.')}
   if(hasil.data.session){await db.auth.signOut();throw Error('Konfirmasi email belum aktif di Supabase. Hubungi admisi sebelum menggunakan akun ini.')}
   setPassword('');setKonfirmasi('');
   if(emailOtpAktif){
    window.sessionStorage.setItem('pmb_email_verifikasi',alamat);
    window.sessionStorage.removeItem('pmb_wa_kode_dikirim');
    window.sessionStorage.removeItem('pmb_pengiriman_otp');
    window.location.assign('/verifikasi-akun');return;
   }
   setTahap('tautan');
  }catch(cause){
   const pesan=cause instanceof Error?cause.message:'Akun belum dapat dibuat. Coba lagi.';
   setEmailTerpakai(/email ini sudah pernah digunakan|user already registered/i.test(pesan));
   setGalat(/error sending confirmation email/i.test(pesan)?'Email konfirmasi belum terkirim karena layanan email PMB sedang bermasalah. Coba lagi setelah pengaturan email diperbaiki.':pesan);
   if(tahap==='data')await muatTantangan();
  }
  finally{setSibuk(false)}
 }

 return <main className="login-page"><Link href="/" className="login-back">← Kembali ke PMB UTDI</Link><div className="login-layout signup-layout">
  <div className="login-story"><span>UTDI.</span><h1>Mulai langkahmu<br/>di sini.</h1><p>Buat satu akun untuk menyimpan pilihan, mengirim pendaftaran, dan memantau hasilnya.</p></div>
  {tahap==='data'?<form onSubmit={e=>void buatAkun(e)}><span className="login-kicker">CALON MAHASISWA BARU</span><h2>Buat akun PMB</h2><p>Isi data kontak aktif. Tim admisi dapat menghubungimu untuk membantu proses pendaftaran.</p>
   <div className="signup-fields">
    <label className="signup-name">Nama lengkap sesuai ijazah <span className="signup-wajib" aria-label="wajib">*</span><input required minLength={3} maxLength={150} autoComplete="name" value={nama} onChange={e=>setNama(e.target.value)}/></label>
    <label className="signup-email">Email <span className="signup-wajib" aria-label="wajib">*</span><input required type="email" autoComplete="email" placeholder="nama@contoh.com" value={email} onChange={e=>setEmail(e.target.value)} aria-invalid={emailTidakValid} aria-describedby="format-email"/><small id="format-email" className={emailTidakValid?'signup-field-error':undefined}>{emailTidakValid?'Format email belum benar. Contoh: nama@contoh.com.':'Gunakan email aktif untuk menerima kode verifikasi.'}</small></label>
    <fieldset className="signup-gender"><legend>Jenis kelamin <span className="signup-wajib" aria-label="wajib">*</span></legend><div className="signup-gender-options"><label><input required type="radio" name="jenis-kelamin" value="L" checked={jenisKelamin==='L'} onChange={e=>setJenisKelamin(e.target.value)}/>Laki-laki</label><label><input type="radio" name="jenis-kelamin" value="P" checked={jenisKelamin==='P'} onChange={e=>setJenisKelamin(e.target.value)}/>Perempuan</label></div></fieldset>
    <div className="signup-phone"><label>Negara <span className="signup-wajib" aria-label="wajib">*</span><select required value={negara} disabled={muatNegara||!kodeNegara.length} onChange={e=>{setNegara(e.target.value);setWa('')}}>{kodeNegara.map(item=><option key={item.kode} value={item.kode}>{item.nama} ({item.awalan})</option>)}</select></label><label>Nomor HP (WhatsApp) <span className="signup-wajib" aria-label="wajib">*</span><input required type="tel" inputMode="numeric" autoComplete="tel-national" placeholder={negara==='ID'?'8123456789':'Nomor tanpa kode negara'} maxLength={14} value={wa} onChange={e=>setWa(e.target.value)} aria-invalid={waTidakValid} aria-describedby="format-wa"/></label><small id="format-wa">Tulis angka tanpa 0 awal atau kode negara. Nomor tersimpan sebagai {pilihanNegara?.awalan??'+…'}{wa||'…'}.</small></div>
    <div className="signup-passwords"><label>Kata sandi <span className="signup-wajib" aria-label="wajib">*</span><div className="login-password-field"><input required type={tampil?'text':'password'} minLength={8} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" aria-label={tampil?'Sembunyikan kata sandi':'Tampilkan kata sandi'} aria-pressed={tampil} onClick={()=>setTampil(!tampil)}>{tampil?'Sembunyikan':'Tampilkan'}</button></div><small>Minimal 8 karakter: huruf besar, huruf kecil, angka, dan simbol.</small></label><label>Ulangi kata sandi <span className="signup-wajib" aria-label="wajib">*</span><div className="login-password-field"><input required type={tampilKonfirmasi?'text':'password'} minLength={8} autoComplete="new-password" value={konfirmasi} onChange={e=>setKonfirmasi(e.target.value)} aria-invalid={Boolean(konfirmasi&&konfirmasi!==password)}/><button type="button" aria-label={tampilKonfirmasi?'Sembunyikan ulangi kata sandi':'Tampilkan ulangi kata sandi'} aria-pressed={tampilKonfirmasi} onClick={()=>setTampilKonfirmasi(!tampilKonfirmasi)}>{tampilKonfirmasi?'Sembunyikan':'Tampilkan'}</button></div></label></div>
   </div>
   <label className="signup-consent"><input required type="checkbox" checked={setuju} onChange={e=>setSetuju(e.target.checked)}/><span>Data yang saya isi benar dan saya bersedia dihubungi UTDI untuk proses PMB. Baca <Link href="/privasi">penggunaan data</Link>. <span className="signup-wajib" aria-label="wajib">*</span></span></label>
   <div className="signup-captcha"><label htmlFor="jawaban-pmb">Pemeriksaan keamanan: berapa {tantangan?.angka_1??'…'} + {tantangan?.angka_2??'…'}? <span className="signup-wajib" aria-label="wajib">*</span></label><div><input id="jawaban-pmb" required inputMode="numeric" pattern="[0-9]+" maxLength={3} value={jawaban} onChange={e=>setJawaban(e.target.value.replace(/\D/g,''))}/><button type="button" onClick={()=>void muatTantangan()} disabled={sibuk}>Ganti soal</button></div></div>
   <button className="pmb-primary" disabled={sibuk||!db||!tantangan||muatNegara||!kodeNegara.length}>{sibuk?'Membuat akun…':otp.wa?'Buat akun dan kirim kode email & WA →':otp.viaServer||emailOtpAktif?'Buat akun dan kirim kode email →':'Buat akun dan kirim konfirmasi email →'}</button>
   <p className="login-switch">Sudah punya akun? <Link href="/masuk">Masuk</Link></p>
   {emailOtpAktif&&<p className="login-switch">Sudah menerima kode? <Link href="/verifikasi-akun">Verifikasi email</Link></p>}
   {galat&&<div className="desk-error" role="alert">{galat}{emailTerpakai&&<p className="signup-existing-actions"><Link href="/masuk">Masuk</Link> · <Link href={`/lupa-kata-sandi?email=${encodeURIComponent(email.trim().toLowerCase())}`}>Lupa kata sandi</Link></p>}</div>}
  </form>:<div className="signup-confirmation"><span className="login-kicker">KONFIRMASI EMAIL</span><h2>Periksa kotak masukmu</h2><p>Supabase mengirim tautan konfirmasi ke <b>{email.trim().toLowerCase()}</b>. Buka tautan itu, lalu masuk ke akun PMB. Periksa folder spam jika email belum terlihat.</p><Link className="pmb-primary" href="/masuk">Masuk setelah konfirmasi →</Link><p>Format kode OTP dan HTML PMB akan diaktifkan setelah layanan pengirim email UTDI terhubung.</p></div>}
 </div></main>;
}
