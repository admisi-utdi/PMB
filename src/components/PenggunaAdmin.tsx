'use client';
import {formatTanggalWaktuId} from '@/lib/format-tanggal-id';
import {useOrbitBusy} from '@/components/OrbitDot';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {useAkunPortal,type PeranPortal} from './PortalShell';
import {ResetSandiAdmin} from './ResetSandiAdmin';
import {UserCog} from 'lucide-react';
import {MenuAksi} from './MenuAksi';
import {useToast} from './Toast';
import {UndanganKaprodiAdmin} from './UndanganKaprodiAdmin';
type Pengguna={id:string;nama:string;email:string;peran:PeranPortal;aktif:boolean;terkonfirmasi:boolean};
type Riwayat={id:string;peran_lama:string;peran_baru:string;aktif_lama:boolean;aktif_baru:boolean;alasan:string;waktu:string};
const peranLabel:Record<PeranPortal,string>={admin:'Admin',operator:'Operator',calon:'Calon mahasiswa',kaprodi:'Kaprodi RPL',pengelola_rpl:'Pengelola RPL'};
export function PenggunaAdmin(){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]),akun=useAkunPortal();
 const [cari,setCari]=useState(''),[query,setQuery]=useState(''),[halaman,setHalaman]=useState(0),[total,setTotal]=useState(0),[daftar,setDaftar]=useState<Pengguna[]>([]);
 const [pilihan,setPilihan]=useState<Pengguna|null>(null),[peran,setPeran]=useState<PeranPortal>('operator'),[aktif,setAktif]=useState(true),[alasan,setAlasan]=useState(''),[tinjau,setTinjau]=useState(false),[riwayat,setRiwayat]=useState<Riwayat[]>([]);
 const [sibuk,setSibuk]=useOrbitBusy('Menyimpan data pengguna…'),[muat,setMuat]=useState(true),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 async function ambil(){const {data,error}=await db.rpc('daftar_pengguna_pmb',{p_cari:query,p_halaman:halaman});if(error)throw Error(error.message);setDaftar(data.pengguna);setTotal(data.total)}
 useEffect(()=>{let hidup=true;setMuat(true);setGalat('');void db.rpc('daftar_pengguna_pmb',{p_cari:query,p_halaman:halaman}).then(({data,error})=>{if(!hidup)return;if(error)setGalat(error.message);else{setDaftar(data.pengguna);setTotal(data.total)}setMuat(false)});return()=>{hidup=false}},[db,query,halaman]);
 useEffect(()=>{let hidup=true;setRiwayat([]);if(pilihan)void db.from('riwayat_akses_pengguna').select('*').eq('pengguna_id',pilihan.id).order('waktu',{ascending:false}).limit(10).then(({data,error})=>{if(!hidup)return;if(error)setGalat(error.message);else setRiwayat(data??[])});return()=>{hidup=false}},[db,pilihan]);
 useEffect(()=>setTinjau(false),[peran,aktif,alasan,pilihan]);
 function pilih(p:Pengguna){setPilihan(p);setPeran(p.peran);setAktif(p.aktif);setAlasan('');setPesan('');setGalat('')}
 const sendiri=pilihan?.id===akun?.id,berubah=!!pilihan&&(peran!==pilihan.peran||aktif!==pilihan.aktif);
 async function simpan(){
  if(!pilihan||!tinjau)return;
  setSibuk(true);setGalat('');setPesan('');
  let tersimpan=false;
  try{
   const {error}=await db.rpc('atur_akses_pengguna',{p_id:pilihan.id,p_peran:peran,p_aktif:aktif,p_alasan:alasan,p_peran_sebelum:pilihan.peran,p_aktif_sebelum:pilihan.aktif});
   if(error)throw Error(error.message);
   tersimpan=true;
   await ambil();setPilihan({...pilihan,peran,aktif});setAlasan('');setTinjau(false);
   setPesan('Perubahan dicatat dalam riwayat akses.');
   toast('sukses','Hak akses pengguna berhasil diperbarui.');
  }catch(e){
   setGalat(e instanceof Error?e.message:String(e));
   if(tersimpan)toast('info','Hak akses tersimpan. Muat ulang untuk melihat daftar terbaru.');
   else toast('galat','Perubahan hak akses belum tersimpan.');
  }finally{setSibuk(false)}
 }
 return <main className="v2-main"><h1>Pengguna & Hak Akses</h1><p>Kelola peran dan akses akun yang sudah terdaftar. Kaprodi RPL dapat diundang dari halaman ini; akun petugas lain dibuat melalui halaman Masuk.</p>
 <UndanganKaprodiAdmin/>
 <section className="v2-panel"><div className="portal-role-grid"><article><b>Admin</b><p>Konfigurasi PMB, skema biaya, dan hak akses pengguna.</p></article><article><b>Operator</b><p>Memeriksa dan memproses pendaftaran. Tidak mengubah tarif atau peran.</p></article><article><b>Calon mahasiswa</b><p>Mendaftar dan melihat biaya, tagihan, serta status miliknya sendiri.</p></article></div>
 <form className="v2-toolbar" onSubmit={e=>{e.preventDefault();setHalaman(0);setQuery(cari.trim());setPilihan(null)}}><label>Cari nama atau email<input value={cari} maxLength={100} onChange={e=>setCari(e.target.value)}/></label><button disabled={muat||sibuk}>Cari pengguna</button></form>
 {galat&&<div className="v2-error" role="alert">{galat}</div>}{pesan&&<div className="v2-success" role="status">{pesan}</div>}
 <div className="v2-scroll"><table className="portal-responsive-table" role="table" aria-label="Pengguna PMB"><thead role="rowgroup"><tr role="row"><th role="columnheader">Nama</th><th role="columnheader">Email</th><th role="columnheader">Peran</th><th role="columnheader">Akses</th><th role="columnheader" className="portal-aksi-ringkas">Aksi</th></tr></thead><tbody role="rowgroup">{daftar.map(p=><tr role="row" key={p.id}><th role="rowheader" data-label="Nama" className="portal-table-name">{p.nama||'Belum diisi'}{p.id===akun?.id&&<small className="portal-self">Akun Anda</small>}</th><td role="cell" data-label="Email" className="portal-table-wide">{p.email}<small className="portal-self">{p.terkonfirmasi?'Email terkonfirmasi':'Belum konfirmasi email'}</small></td><td role="cell" data-label="Peran">{peranLabel[p.peran]}</td><td role="cell" data-label="Akses"><span className={p.aktif?'portal-status aktif':'portal-status'}>{p.aktif?'Aktif':'Nonaktif'}</span></td><td role="cell" data-label="Aksi" className="portal-table-action">
  <MenuAksi label={'Aksi '+(p.nama||p.email)} items={[
   {label:'Atur akses',title:'Atur akses '+(p.nama||p.email),icon:UserCog,disabled:sibuk||muat,onSelect:()=>pilih(p)},
  ]}/>
 </td></tr>)}</tbody></table></div>
 {muat?<p>Memuat pengguna…</p>:!daftar.length&&<p>Tidak ada pengguna yang sesuai pencarian.</p>}<div className="v2-toolbar"><span>{total} pengguna · Halaman {halaman+1}</span><button disabled={muat||sibuk||halaman===0} onClick={()=>{setHalaman(halaman-1);setPilihan(null)}}>Sebelumnya</button><button disabled={muat||sibuk||(halaman+1)*30>=total} onClick={()=>{setHalaman(halaman+1);setPilihan(null)}}>Berikutnya</button></div></section>
 {pilihan&&<section className="v2-panel"><h2>Akses {pilihan.nama||pilihan.email}</h2><p>{pilihan.email}</p>{sendiri&&<p className="v2-lock-note">Peran dan akses akun sendiri dikunci untuk mencegah kehilangan akses admin.</p>}<div className="v2-form"><label>Peran<select value={peran} disabled={sendiri||sibuk} onChange={e=>setPeran(e.target.value as PeranPortal)}><option value="calon">Calon mahasiswa</option><option value="operator">Operator</option><option value="admin">Admin</option></select></label><label>Akses aplikasi<select value={aktif?'aktif':'nonaktif'} disabled={sendiri||sibuk} onChange={e=>setAktif(e.target.value==='aktif')}><option value="aktif">Aktif</option><option value="nonaktif">Nonaktif</option></select></label><label>Alasan perubahan<input value={alasan} disabled={sendiri||sibuk} onChange={e=>setAlasan(e.target.value)}/></label></div>
 <div className="v2-toolbar"><button className={tinjau?undefined:'v2-primary'} disabled={sendiri||sibuk||!berubah||alasan.trim().length<5} onClick={()=>setTinjau(true)}>Tinjau perubahan</button><button type="button" disabled={sibuk} onClick={()=>{setPeran(pilihan.peran);setAktif(pilihan.aktif);setAlasan('');setTinjau(false);setGalat('')}}>Batal</button></div>
 {tinjau&&<div className="v2-first-bill"><h3>Konfirmasi perubahan untuk {pilihan.email}</h3><p>Peran: <b>{peranLabel[pilihan.peran]} → {peranLabel[peran]}</b><br/>Akses: <b>{pilihan.aktif?'Aktif':'Nonaktif'} → {aktif?'Aktif':'Nonaktif'}</b></p><p>{!aktif?'Akun akan kehilangan akses ke data dan proses PMB. Akun login serta data pendaftaran tidak dihapus.':peran==='admin'?'Akun dapat mengatur PMB, mengakses data pendaftar, dan mengelola akses pengguna.':peran==='operator'?'Akun dapat mengakses dan memproses pendaftaran.':'Akun dapat mengakses pendaftarannya sendiri.'}</p><div className="v2-editor-actions"><button className="v2-primary" disabled={sibuk} onClick={()=>void simpan()}>{sibuk?'Menyimpan…':'Konfirmasi & simpan akses'}</button><button type="button" disabled={sibuk} onClick={()=>setTinjau(false)}>Batal</button></div></div>}
 <h3>Riwayat perubahan akses</h3>{!riwayat.length?<p>Belum ada perubahan akses yang dicatat.</p>:riwayat.map(r=><div className="v2-detail" key={r.id}><span>{r.peran_lama} → {r.peran_baru} · {r.aktif_lama?'Aktif':'Nonaktif'} → {r.aktif_baru?'Aktif':'Nonaktif'}<small>{r.alasan}</small></span><span>{formatTanggalWaktuId(r.waktu)}</span></div>)}</section>}
 {pilihan?.peran==='calon'&&<section className="v2-panel"><ResetSandiAdmin key={pilihan.id} calon={pilihan}/></section>}
 </main>;
}

