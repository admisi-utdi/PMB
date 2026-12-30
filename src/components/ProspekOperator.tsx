'use client';
import {formatTanggalId} from '@/lib/format-tanggal-id';
import {useOrbitBusy} from '@/components/OrbitDot';

import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import {NotebookPen,Trash2} from 'lucide-react';
import {createPmbClient} from '@/lib/supabase';
import {ConfirmDialog} from '@/components/ConfirmDialog';
import {MenuAksi} from './MenuAksi';
import {useToast} from './Toast';

type Prospek={id:string;nama:string;email:string|null;whatsapp:string|null;jenis_kelamin:string|null;dibuat_pada:string;status_tindak_lanjut:string;catatan_tindak_lanjut:string;email_terverifikasi:boolean;sudah_mendaftar:boolean};
const status=['baru','dihubungi','menunggu','selesai'];

export function ProspekOperator({bolehHapus=false}:{bolehHapus?:boolean}){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]);
 const [cari,setCari]=useState(''),[query,setQuery]=useState(''),[halaman,setHalaman]=useState(0);
 const [daftar,setDaftar]=useState<Prospek[]>([]),[total,setTotal]=useState(0),[pilihan,setPilihan]=useState<Prospek|null>(null);
 const [hapus,setHapus]=useState<Prospek|null>(null);
 const panel=useRef<HTMLElement>(null);
 useEffect(()=>{if(pilihan)panel.current?.focus()},[pilihan]);
 const [statusBaru,setStatusBaru]=useState('baru'),[catatan,setCatatan]=useState(''),[sibuk,setSibuk]=useOrbitBusy('Menyimpan tindak lanjut calon…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 async function ambil(){
  const {data,error}=await db.rpc('daftar_prospek_pmb',{p_cari:query,p_halaman:halaman});
  if(error)throw Error(error.message);
  setDaftar((data?.prospek??[]) as Prospek[]);setTotal(Number(data?.total??0));
 }
 useEffect(()=>{let hidup=true;void db.rpc('daftar_prospek_pmb',{p_cari:query,p_halaman:halaman}).then(({data,error})=>{if(!hidup)return;if(error)setGalat(error.message);else{setDaftar((data?.prospek??[]) as Prospek[]);setTotal(Number(data?.total??0))}});return()=>{hidup=false}},[db,query,halaman]);
 function pilih(p:Prospek){setPilihan(p);setStatusBaru(p.status_tindak_lanjut);setCatatan(p.catatan_tindak_lanjut);setPesan('');setGalat('')}
 async function simpan(){
  if(!pilihan)return;
  setSibuk(true);setGalat('');setPesan('');
  let tersimpan=false;
  try{
   const {error}=await db.rpc('catat_tindak_lanjut_pmb',{p_pengguna_id:pilihan.id,p_status:statusBaru,p_catatan:catatan});
   if(error)throw Error(error.message);
   tersimpan=true;
   await ambil();setPilihan(null);
   toast('sukses','Tindak lanjut tersimpan.');
  }catch(cause){
   setGalat(cause instanceof Error?cause.message:'Belum dapat menyimpan tindak lanjut.');
   if(tersimpan)toast('info','Tindak lanjut tersimpan. Muat ulang untuk melihat perubahannya.');
   else toast('galat','Tindak lanjut belum dapat disimpan. Periksa pesan di halaman ini.');
  }finally{setSibuk(false)}
 }
 async function hapusCalon(){if(!hapus?.email)return;setSibuk(true);setGalat('');setPesan('');try{
  const {data:{session}}=await db.auth.getSession();
  if(!session)throw Error('Sesi berakhir. Silakan masuk kembali.');
  const response=await fetch('/api/admin/calon-baru/hapus',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({id:hapus.id,email:hapus.email})});
  const result=await response.json();
  if(!response.ok&&response.status!==404)throw Error(result.pesan??'Akun belum dapat dihapus.');
  setDaftar(sekarang=>sekarang.filter(p=>p.id!==hapus.id));setTotal(sekarang=>Math.max(0,sekarang-1));
  setHapus(null);if(pilihan?.id===hapus.id)setPilihan(null);
  setPesan(response.ok?result.pesan:'Akun sudah tidak ada. Daftar calon diperbarui.');
  if(response.ok)toast('sukses','Akun calon berhasil dihapus.');
  else toast('info','Daftar calon diperbarui.');
  void ambil().catch(()=>{});
 }catch(cause){
  setGalat(cause instanceof Error?cause.message:'Akun belum dapat dihapus.');setHapus(null);
  toast('galat','Akun calon belum dapat dihapus. Periksa pesan di halaman ini.');
 }finally{setSibuk(false)}}
 function cariData(event:FormEvent<HTMLFormElement>){event.preventDefault();setHalaman(0);setQuery(cari.trim())}
 return <main className="v2-main"><h1>Calon yang membuat akun</h1><p>Data kontak calon muncul sejak akun dibuat, termasuk sebelum formulir PMB dikirim. Hubungi calon sesuai persetujuan yang diberikan saat membuat akun.</p>
  <section className="v2-panel"><form className="v2-toolbar" onSubmit={cariData}><label>Cari nama, email, atau WhatsApp<input value={cari} onChange={e=>setCari(e.target.value)} maxLength={100}/></label><button type="submit">Cari</button></form>
   {pesan&&<p role="status">{pesan}</p>}{galat&&<p className="v2-error" role="alert">{galat}</p>}
   <div className="v2-scroll"><table className="portal-responsive-table prospek-table" role="table" aria-label="Calon baru"><thead role="rowgroup"><tr role="row"><th role="columnheader">Nama calon</th><th role="columnheader">Tanggal akun dibuat</th><th role="columnheader">Kontak</th><th role="columnheader">Akun</th><th role="columnheader">PMB</th><th role="columnheader">Tindak lanjut</th><th role="columnheader">Aksi</th></tr></thead><tbody role="rowgroup">{daftar.map(p=><tr role="row" key={p.id}><td role="cell" data-label="Nama calon" className="portal-table-name"><b>{p.nama||'Nama belum tersedia'}</b></td><td role="cell" data-label="Tanggal akun dibuat">{formatTanggalId(p.dibuat_pada)}</td><td role="cell" data-label="Kontak" className="portal-table-wide">{p.email??'—'}<br/>{p.whatsapp??'Nomor belum tersedia'}</td><td role="cell" data-label="Akun">{p.email_terverifikasi?'Email terverifikasi':'Menunggu OTP'}</td><td role="cell" data-label="PMB">{p.sudah_mendaftar?'Sudah mendaftar':'Belum mendaftar'}</td><td role="cell" data-label="Tindak lanjut">{p.status_tindak_lanjut}</td>
    <td role="cell" data-label="Aksi" className="portal-table-action">
     <MenuAksi label={'Aksi '+(p.nama||p.email||'calon')} items={[
      {label:'Catat tindak lanjut',ariaLabel:bolehHapus&&!p.sudah_mendaftar?undefined:'Catat tindak lanjut '+(p.nama||p.email||'calon'),
       icon:NotebookPen,disabled:sibuk,onSelect:()=>pilih(p)},
      bolehHapus&&!p.sudah_mendaftar&&{
       label:'Hapus akun',icon:Trash2,danger:true,disabled:sibuk||!p.email,
       onSelect:()=>{setHapus(p);setGalat('');setPesan('')},
      },
     ]}/>
    </td>
   </tr>)}</tbody></table></div>
   {!daftar.length&&<p>Belum ada calon yang sesuai pencarian.</p>}
   <div className="v2-toolbar"><span>{total} calon · Halaman {halaman+1}</span><button type="button" disabled={halaman===0} onClick={()=>setHalaman(halaman-1)}>Sebelumnya</button><button type="button" disabled={(halaman+1)*30>=total} onClick={()=>setHalaman(halaman+1)}>Berikutnya</button></div>
  </section>
  {pilihan&&<section ref={panel} className="v2-panel" tabIndex={-1} aria-labelledby="judul-tindak-lanjut"><h2 id="judul-tindak-lanjut">Tindak lanjut: {pilihan.nama}</h2><p>{pilihan.email} · {pilihan.whatsapp}</p><div className="v2-form"><label>Status<select value={statusBaru} onChange={e=>setStatusBaru(e.target.value)}>{status.map(s=><option key={s} value={s}>{s}</option>)}</select></label><label>Catatan<input required minLength={3} maxLength={1000} value={catatan} onChange={e=>setCatatan(e.target.value)} placeholder="Contoh: Menghubungi calon melalui WhatsApp"/></label></div><div className="v2-toolbar"><button className="v2-primary" type="button" disabled={sibuk||catatan.trim().length<3} onClick={()=>void simpan()}>{sibuk?'Menyimpan…':'Simpan tindak lanjut'}</button><button type="button" onClick={()=>setPilihan(null)}>Batal</button></div></section>}
  <ConfirmDialog open={Boolean(hapus)} title="Hapus akun calon?" description={`Akun ${hapus?.nama??''} (${hapus?.email??''}) dan catatan tindak lanjutnya akan dihapus permanen. Tindakan ini tidak dapat dibatalkan.`} confirmLabel="Ya, hapus akun" danger busy={sibuk} onConfirm={()=>void hapusCalon()} onCancel={()=>setHapus(null)}/>
 </main>
}

