'use client';
import {useToast} from './Toast';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {formatTanggalWaktuId} from '@/lib/format-tanggal-id';
import styles from './ResetSandiAdmin.module.css';

type Riwayat={id:string;admin_id:string;admin?:{nama:string}|null;metode:string;status:string;alasan:string;waktu:string};
export function ResetSandiAdmin({calon}:{calon:{id:string;email:string;aktif:boolean}}){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]);
 const [alasan,setAlasan]=useState(''),[konfirmasi,setKonfirmasi]=useState(false),[tautan,setTautan]=useState(''),[sibuk,setSibuk]=useState(false),[galat,setGalat]=useState(''),[pesan,setPesan]=useState(''),[versi,setVersi]=useState(0),[riwayat,setRiwayat]=useState<Riwayat[]>([]);
 useEffect(()=>{let hidup=true;void db.from('riwayat_reset_sandi_pmb').select('id,admin_id,metode,status,alasan,waktu,admin:pengguna!riwayat_reset_sandi_pmb_admin_id_fkey(nama)').eq('pengguna_id',calon.id).order('waktu',{ascending:false}).limit(10).then(({data,error})=>{if(!hidup)return;if(error)setGalat('Riwayat reset belum dapat dimuat.');else setRiwayat((data??[]) as unknown as Riwayat[])});return()=>{hidup=false}},[db,calon.id,versi]);
 async function proses(metode:'email'|'tautan'){
  if(sibuk)return;setSibuk(true);setTautan('');setPesan('');setGalat('');
  try{
   const {data}=await db.auth.getSession();
   if(!data.session)throw Error('Sesi berakhir. Silakan masuk kembali.');
   const response=await fetch('/api/admin/reset-sandi',{method:'POST',headers:{Authorization:`Bearer ${data.session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({id:calon.id,metode,alasan:alasan.trim(),konfirmasi})});
   const hasil=await response.json();if(!response.ok)throw Error(hasil.pesan??'Reset belum berhasil.');
   toast('sukses',metode==='email'?'Email reset sandi dikirim.':'Tautan reset sandi dibuat.');
   setTautan(hasil.tautan??'');setPesan(hasil.pesan);setKonfirmasi(false);
  }catch(e){toast('galat','Permintaan reset sandi belum berhasil.');setGalat(e instanceof Error?e.message:'Reset belum berhasil.')}
  finally{setSibuk(false);setVersi(v=>v+1)}
 }
 return <section className={styles.panel} aria-label="Pemulihan sandi calon"><h3>Reset sandi calon</h3><p>Kirim ke <strong>{calon.email}</strong> atau salin tautan untuk disampaikan langsung kepada pemilik akun.</p>
 {!calon.aktif&&<p className="v2-lock-note">Pemulihan tersedia setelah akses akun calon diaktifkan.</p>}
 <label>Alasan reset sandi<input maxLength={500} value={alasan} disabled={sibuk||!calon.aktif} onChange={e=>setAlasan(e.target.value)} placeholder="Contoh: calon lupa sandi dan sudah dikonfirmasi"/></label>
 <label className={styles.check}><input type="checkbox" checked={konfirmasi} disabled={sibuk||!calon.aktif} onChange={e=>setKonfirmasi(e.target.checked)}/><span>Identitas calon dan permintaan reset sudah saya konfirmasi.</span></label>
 <div className="v2-toolbar"><button type="button" className="v2-primary" disabled={sibuk||!calon.aktif||!konfirmasi||alasan.trim().length<5} onClick={()=>void proses('email')}>Kirim email reset</button><button type="button" disabled={sibuk||!calon.aktif||!konfirmasi||alasan.trim().length<5} onClick={()=>void proses('tautan')}>Buat tautan reset</button></div>
 {sibuk&&<p role="status">Memproses permintaan reset…</p>}{galat&&<p role="alert" className="v2-error">{galat}</p>}{pesan&&<p role="status" className="v2-success">{pesan}</p>}
 {tautan&&<div className={styles.result}><label>Tautan reset sandi<textarea readOnly value={tautan} rows={3}/></label><p>Rahasia dan sekali pakai selama masih berlaku. Jangan dibuka di sesi Admin; kirim hanya kepada pemilik akun.</p><div className="v2-toolbar"><button type="button" onClick={()=>void navigator.clipboard.writeText(tautan).then(()=>setPesan('Tautan disalin.')).catch(()=>setGalat('Salin tautan secara manual dari kotak di atas.'))}>Salin tautan reset</button><button type="button" onClick={()=>setTautan('')}>Sembunyikan tautan</button></div></div>}
 <details className={styles.history}><summary>Riwayat permintaan reset ({riwayat.length})</summary>{riwayat.length?riwayat.map(r=><p key={r.id}><b>{r.metode==='email'?'Email':'Tautan'} · {({diproses:'Diproses',terkirim:'Terkirim',dibuat:'Dibuat',gagal:'Gagal'} as Record<string,string>)[r.status]??r.status}</b><br/>{formatTanggalWaktuId(r.waktu)} WIB · {r.admin?.nama||'Admin'}<br/>{r.alasan}</p>):<p>Belum ada permintaan reset.</p>}</details></section>;
}
