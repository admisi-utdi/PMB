'use client';

import {useEffect,useMemo,useState,type FormEvent} from 'react';
import {createPmbClient} from '@/lib/supabase';

type Prospek={id:string;nama:string;email:string|null;whatsapp:string|null;jenis_kelamin:string|null;dibuat_pada:string;status_tindak_lanjut:string;catatan_tindak_lanjut:string;email_terverifikasi:boolean;sudah_mendaftar:boolean};
const status=['baru','dihubungi','menunggu','selesai'];

export function ProspekOperator(){
 const db=useMemo(()=>createPmbClient(),[]);
 const [cari,setCari]=useState(''),[query,setQuery]=useState(''),[halaman,setHalaman]=useState(0);
 const [daftar,setDaftar]=useState<Prospek[]>([]),[total,setTotal]=useState(0),[pilihan,setPilihan]=useState<Prospek|null>(null);
 const [statusBaru,setStatusBaru]=useState('baru'),[catatan,setCatatan]=useState(''),[sibuk,setSibuk]=useState(false),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 async function ambil(){
  const {data,error}=await db.rpc('daftar_prospek_pmb',{p_cari:query,p_halaman:halaman});
  if(error)throw Error(error.message);
  setDaftar((data?.prospek??[]) as Prospek[]);setTotal(Number(data?.total??0));
 }
 useEffect(()=>{let hidup=true;void db.rpc('daftar_prospek_pmb',{p_cari:query,p_halaman:halaman}).then(({data,error})=>{if(!hidup)return;if(error)setGalat(error.message);else{setDaftar((data?.prospek??[]) as Prospek[]);setTotal(Number(data?.total??0))}});return()=>{hidup=false}},[db,query,halaman]);
 function pilih(p:Prospek){setPilihan(p);setStatusBaru(p.status_tindak_lanjut);setCatatan(p.catatan_tindak_lanjut);setPesan('');setGalat('')}
 async function simpan(){if(!pilihan)return;setSibuk(true);setGalat('');setPesan('');try{
  const {error}=await db.rpc('catat_tindak_lanjut_pmb',{p_pengguna_id:pilihan.id,p_status:statusBaru,p_catatan:catatan});
  if(error)throw Error(error.message);await ambil();setPilihan(null);setPesan('Tindak lanjut tersimpan.');
 }catch(cause){setGalat(cause instanceof Error?cause.message:'Belum dapat menyimpan tindak lanjut.')}finally{setSibuk(false)}}
 function cariData(event:FormEvent<HTMLFormElement>){event.preventDefault();setHalaman(0);setQuery(cari.trim())}
 return <main className="v2-main"><h1>Calon yang membuat akun</h1><p>Data kontak calon muncul sejak akun dibuat, termasuk sebelum formulir PMB dikirim. Hubungi calon sesuai persetujuan yang diberikan saat membuat akun.</p>
  <section className="v2-panel"><form className="v2-toolbar" onSubmit={cariData}><label>Cari nama, email, atau WhatsApp<input value={cari} onChange={e=>setCari(e.target.value)} maxLength={100}/></label><button type="submit">Cari</button></form>
   {pesan&&<p role="status">{pesan}</p>}{galat&&<p className="v2-error" role="alert">{galat}</p>}
   <div className="v2-scroll"><table><thead><tr><th>Calon</th><th>Kontak</th><th>Akun</th><th>PMB</th><th>Tindak lanjut</th><th></th></tr></thead><tbody>{daftar.map(p=><tr key={p.id}><td><b>{p.nama||'Nama belum tersedia'}</b><small>{new Date(p.dibuat_pada).toLocaleDateString('id-ID')}</small></td><td>{p.email??'—'}<br/>{p.whatsapp??'Nomor belum tersedia'}</td><td>{p.email_terverifikasi?'Email terverifikasi':'Menunggu OTP'}</td><td>{p.sudah_mendaftar?'Sudah mendaftar':'Belum mendaftar'}</td><td>{p.status_tindak_lanjut}</td><td><button type="button" onClick={()=>pilih(p)}>Catat</button></td></tr>)}</tbody></table></div>
   {!daftar.length&&<p>Belum ada calon yang sesuai pencarian.</p>}
   <div className="v2-toolbar"><span>{total} calon · Halaman {halaman+1}</span><button type="button" disabled={halaman===0} onClick={()=>setHalaman(halaman-1)}>Sebelumnya</button><button type="button" disabled={(halaman+1)*30>=total} onClick={()=>setHalaman(halaman+1)}>Berikutnya</button></div>
  </section>
  {pilihan&&<section className="v2-panel"><h2>Tindak lanjut: {pilihan.nama}</h2><p>{pilihan.email} · {pilihan.whatsapp}</p><div className="v2-form"><label>Status<select value={statusBaru} onChange={e=>setStatusBaru(e.target.value)}>{status.map(s=><option key={s} value={s}>{s}</option>)}</select></label><label>Catatan<input required minLength={3} maxLength={1000} value={catatan} onChange={e=>setCatatan(e.target.value)} placeholder="Contoh: Menghubungi calon melalui WhatsApp"/></label></div><div className="v2-toolbar"><button type="button" disabled={sibuk||catatan.trim().length<3} onClick={()=>void simpan()}>{sibuk?'Menyimpan…':'Simpan tindak lanjut'}</button><button type="button" onClick={()=>setPilihan(null)}>Batal</button></div></section>}
 </main>
}
