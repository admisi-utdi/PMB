'use client';

import {useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';

export function UndanganKaprodiAdmin({selesai}:{selesai:()=>void}){
 const db=useMemo(createPmbClient,[]);
 const [nama,setNama]=useState(''),[email,setEmail]=useState('');
 const [sibuk,setSibuk]=useState(false),[pesan,setPesan]=useState(''),[galat,setGalat]=useState('');
 async function undang(){
  if(sibuk||nama.trim().length<3||!email.trim())return;
  setSibuk(true);setGalat('');setPesan('');
  try{
   const {data:{session}}=await db.auth.getSession();
   if(!session)throw Error('Silakan masuk kembali.');
   const response=await fetch('/api/admin/kaprodi/undang',{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},
    body:JSON.stringify({nama:nama.trim(),email:email.trim()}),
   });
   const hasil=await response.json();
   if(!response.ok)throw Error(hasil.pesan??'Undangan belum terkirim.');
   setPesan(hasil.pesan);setNama('');setEmail('');selesai();
  }catch(error){setGalat(error instanceof Error?error.message:'Undangan belum terkirim.');}
  finally{setSibuk(false)}
 }
 return <section className="v2-panel"><h2>Tambah akun Kaprodi RPL</h2>
  <p>Undang Kaprodi melalui email. Setelah akun dibuat, tetapkan program studi pada menu Admin RPL. Penerima membuat kata sandinya sendiri.</p>
  {galat&&<p role="alert" className="v2-error">{galat}</p>}{pesan&&<p role="status" className="v2-success">{pesan}</p>}
  <div className="v2-form"><label>Nama Kaprodi<input value={nama} maxLength={150} onChange={e=>setNama(e.target.value)}/></label>
   <label>Email Kaprodi<input type="email" value={email} maxLength={254} onChange={e=>setEmail(e.target.value)}/></label></div>
  <button type="button" className="v2-primary" disabled={sibuk||nama.trim().length<3||!email.trim()} onClick={()=>void undang()}>{sibuk?'Mengirim…':'Kirim undangan akun'}</button>
 </section>;
}

