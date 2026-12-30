'use client';

import Link from 'next/link';
import {useMemo,useState,type FormEvent} from 'react';
import {createPmbClient} from '@/lib/supabase';
import type {AkunPendaftaranAdmin} from '@/lib/pendaftaran-admin';
import {ConfirmDialog} from './ConfirmDialog';
import {PmbV2} from './PmbV2';
import {useOrbitBusy} from './OrbitDot';
import {useToast} from './Toast';

export function TambahPendaftarAdmin(){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]);
 const [calon,setCalon]=useState<AkunPendaftaranAdmin|null>(null);
 const [hasil,setHasil]=useState<{id:string;pesan?:string}|null>(null);
 const [galat,setGalat]=useState('');
 const [sibuk,setSibuk]=useOrbitBusy('Menyiapkan akun calon…');

 async function siapkan(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(sibuk)return;
  const data=new FormData(event.currentTarget);
  setSibuk(true);
  setGalat('');
  try{
   const {data:{session}}=await db.auth.getSession();
   if(!session)throw Error('Sesi berakhir. Silakan masuk kembali.');
   const res=await fetch('/api/admin/pendaftaran/akun',{
    method:'POST',
    headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({nama:data.get('nama'),email:data.get('email'),whatsapp:data.get('whatsapp'),jenisKelamin:data.get('jenisKelamin'),setuju:data.has('setuju')}),
   });
   const result=await res.json();
   if(!res.ok)throw Error(result.pesan??'Akun calon belum dapat disiapkan.');
   setCalon(result.calon);
   toast('sukses','Akun calon siap. Lanjutkan pengisian formulir.');
  }catch(error){setGalat(error instanceof Error?error.message:'Akun calon belum dapat disiapkan.')}
  finally{setSibuk(false)}
 }

 if(calon&&!hasil)return <PmbV2 halaman="calon" pendaftaranAdmin={calon} selesaiAdmin={async(pesan,id)=>{
  if(id){
   setHasil({id,pesan});
   toast('sukses','Pendaftaran calon berhasil disimpan.');
  }
 }}/>;

 return <main className="v2-main">
  <Link className="v2-back-link" href="/admin/proses">← Kembali ke ringkasan proses</Link>
  <h1>Tambah pendaftar</h1>
  {hasil?<section className="v2-panel">
   <h2>Pendaftaran berhasil dikirim</h2>
   <p>{calon?.nama} · {calon?.email}</p>
   {calon?.perluAturSandi&&<p>Calon dapat membuka akun dengan memilih <b>Lupa kata sandi</b> pada halaman Masuk dan memakai emailnya untuk membuat kata sandi.</p>}
   {hasil.pesan&&<p className="v2-note">{hasil.pesan}</p>}
   <div className="v2-toolbar">
    <Link className="v2-primary" href={'/admin/pendaftaran?detail='+encodeURIComponent(hasil.id)}>Buka detail pendaftaran</Link>
    <button type="button" onClick={()=>{setHasil(null);setCalon(null)}}>Tambah pendaftar lain</button>
   </div>
  </section>:<section className="v2-panel">
   <h2>Akun calon</h2>
   <p>Pakai email aktif milik calon. Sistem akan memakai akun calon yang sudah ada atau menyiapkan akun baru sebelum formulir pendaftaran diisi.</p>
   <form className="v2-form" onSubmit={event=>void siapkan(event)}>
    <label>Nama calon <span className="signup-wajib">*</span><input name="nama" required minLength={3} maxLength={150} autoComplete="off"/></label>
    <label>Email calon <span className="signup-wajib">*</span><input name="email" type="email" required maxLength={254} autoComplete="off"/></label>
    <label>WhatsApp calon <span className="signup-wajib">*</span><input name="whatsapp" type="tel" required pattern="\+[1-9][0-9]{7,14}" placeholder="+628123456789" autoComplete="off"/></label>
    <label>Jenis kelamin <span className="signup-wajib">*</span><select name="jenisKelamin" required defaultValue=""><option value="">Pilih jenis kelamin</option><option value="L">Laki-laki</option><option value="P">Perempuan</option></select></label>
    <label className="v2-check pendaftaran-awal-lebar"><input type="checkbox" name="setuju" required/><span>Calon telah mengizinkan Admisi memproses data untuk pendaftaran.</span></label>
    <div className="pendaftaran-awal-lebar"><button type="submit" className="v2-primary" disabled={sibuk}>Lanjut ke formulir</button></div>
   </form>
  </section>}
  <ConfirmDialog open={!!galat} alertOnly title="Periksa data calon" description={galat} confirmLabel="Mengerti" onCancel={()=>setGalat('')} onConfirm={()=>setGalat('')}/>
 </main>;
}
