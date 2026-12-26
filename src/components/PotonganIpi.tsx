'use client';
import {formatTanggalWaktuId} from '@/lib/format-tanggal-id';
import {useOrbitBusy} from '@/components/OrbitDot';

import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {createPmbClient} from '@/lib/supabase';
import {InputRupiah,formatNominal} from './InputRupiah';

type Skema={id:string;nama:string;jenis:'persen'|'nominal';nilai:number;keterangan:string;aktif:boolean};
type Harga={
 biaya_daftar:number;ipi_awal:number;potongan_ipi:number;potongan_umum_asli?:number;ipi_bersih:number;
 tagihan_pertama:number;semester_1:number;jadwal_ipi?:{urut:number}[];
 nama_potongan_umum?:string;nama_potongan_khusus?:string;jenis_potongan_terpilih?:string;
};
type Calon={
 id:string;nomor:string;nama:string;konfigurasi_id:string;kode_prodi:string;status:string;dikirim_pada:string;
 dasar_seleksi:string;alumni_utdi:boolean;seleksi_terverifikasi:boolean|null;
 alumni_terverifikasi:boolean|null;rincian_biaya:Harga;
};
type Aturan={
 id:string;konfigurasi_id:string;kode_prodi:string;nama:string;dasar:'seleksi'|'alumni';kode_seleksi:string|null;
 jenis:'persen'|'nominal';nilai:number;mulai:string|null;selesai:string|null;aktif:boolean;
};
type Riwayat={id:string;pendaftaran_id:string;alasan:string;waktu:string;sebelum:Harga;sesudah:Harga};
const kosong:Skema={id:'',nama:'',jenis:'persen',nilai:10,keterangan:'',aktif:true};
const rp=(n:number|undefined)=>'Rp'+formatNominal(n??0);

export function PotonganIpi({konfigurasiId,mode='pengaturan'}:{konfigurasiId?:string;mode?:'pengaturan'|'keputusan'}){
 const db=useMemo(()=>createPmbClient(),[]);
 const [skema,setSkema]=useState<Skema[]>([]);
 const [aturan,setAturan]=useState<Aturan[]>([]);
 const [calon,setCalon]=useState<Calon[]>([]);
 const [riwayat,setRiwayat]=useState<Riwayat[]>([]);
 const [form,setForm]=useState<Skema>(kosong);
 const [edit,setEdit]=useState(true);
 const [pilihCalon,setPilihCalon]=useState('');
 const [pilihan,setPilihan]=useState('bawaan');
 const [alasan,setAlasan]=useState('');
 const [pratinjau,setPratinjau]=useState<Harga|null>(null);
 const [sibuk,setSibuk]=useOrbitBusy('Menyimpan potongan IPI…');
 const [galat,setGalat]=useState('');
 const [pesan,setPesan]=useState('');
 const p=calon.find(x=>x.id===pilihCalon);
 const calonSiap=calon.filter(x=>!['diterima','ditolak'].includes(x.status)&&(x.rincian_biaya?.jadwal_ipi?.length??0)>0&&x.seleksi_terverifikasi!==null);
 const calonMenunggu=calon.filter(x=>!['diterima','ditolak'].includes(x.status)&&(x.rincian_biaya?.jadwal_ipi?.length??0)>0&&x.seleksi_terverifikasi===null).length;
 const riwayatVersi=riwayat.filter(x=>calon.some(c=>c.id===x.pendaftaran_id));
 const tanggal=p?new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(p.dikirim_pada)):undefined;
 const aturanLayak=p?aturan.filter(a=>
  a.konfigurasi_id===p.konfigurasi_id&&a.kode_prodi===p.kode_prodi&&a.aktif&&
  (!a.mulai||!!tanggal&&tanggal>=a.mulai)&&(!a.selesai||!!tanggal&&tanggal<=a.selesai)&&
  ((a.dasar==='seleksi'&&a.kode_seleksi===p.dasar_seleksi&&p.seleksi_terverifikasi===true)||
   (a.dasar==='alumni'&&p.alumni_utdi&&p.alumni_terverifikasi===true))
 ):[];
 const sudahDiverifikasi=p?.seleksi_terverifikasi!==null&&p?.seleksi_terverifikasi!==undefined;

 async function muat(){
  let aturanQuery=db.from('aturan_potongan_spa').select('*');
  let calonQuery=db.from('pendaftaran').select('id,nomor,nama,konfigurasi_id,kode_prodi,status,dikirim_pada,dasar_seleksi,alumni_utdi,seleksi_terverifikasi,alumni_terverifikasi,rincian_biaya').neq('status','ditolak').order('dikirim_pada',{ascending:false});
  if(konfigurasiId){aturanQuery=aturanQuery.eq('konfigurasi_id',konfigurasiId);calonQuery=calonQuery.eq('konfigurasi_id',konfigurasiId)}
  const [s,a,c,r]=await Promise.all([
   db.from('skema_potongan_ipi').select('*').order('dibuat_pada',{ascending:false}),
   aturanQuery,
   calonQuery,
   db.from('riwayat_potongan_ipi').select('id,pendaftaran_id,alasan,waktu,sebelum,sesudah').order('waktu',{ascending:false}).limit(20)
  ]);
  if(s.error||a.error||c.error||r.error)throw Error(s.error?.message??a.error?.message??c.error?.message??r.error?.message);
  setSkema(s.data??[]);setAturan(a.data??[]);setCalon(c.data??[]);setRiwayat(r.data??[]);
 }
 useEffect(()=>{void muat().catch(e=>setGalat(e.message))},[db,konfigurasiId]);
 useEffect(()=>setPratinjau(null),[pilihCalon,pilihan]);
 async function aksi(fn:()=>Promise<void>){
  setSibuk(true);setGalat('');setPesan('');
  try{await fn()}catch(e){setGalat(e instanceof Error?e.message:String(e))}
  finally{setSibuk(false)}
 }
 function pilihSkema(id:string){setForm(skema.find(x=>x.id===id)??kosong);setEdit(!id)}

 async function hitungPilihan(){
  if(!p)return;
  const khusus=pilihan.startsWith('khusus:');
  const {data,error}=khusus
   ?await db.rpc('pratinjau_potongan_ipi',{p_pendaftaran:p.id,p_skema:pilihan.slice(7)})
   :await db.rpc('pratinjau_aturan_spa',{p_pendaftaran:p.id,p_aturan:pilihan.startsWith('aturan:')?pilihan.slice(7):null});
  if(error)throw Error(error.message);
  setPratinjau(data);
 }
 async function tetapkan(){
  if(!p||!pratinjau)return;
  if(!window.confirm(`Tetapkan pilihan potongan untuk ${p.nama}?`))return;
  const khusus=pilihan.startsWith('khusus:');
  const {error}=khusus
   ?await db.rpc('tetapkan_potongan_ipi',{p_pendaftaran:p.id,p_skema:pilihan.slice(7),p_alasan:alasan,p_pratinjau:pratinjau})
   :await db.rpc('tetapkan_aturan_spa',{p_pendaftaran:p.id,p_aturan:pilihan.startsWith('aturan:')?pilihan.slice(7):null,p_alasan:alasan,p_pratinjau:pratinjau});
  if(error)throw Error(error.message);
  setPratinjau(null);setAlasan('');
  await muat();
  setPesan('Keputusan potongan tersimpan dalam riwayat.');
 }

 return <div className="v2-potongan-khusus">
  {galat&&<div className="v2-error" role="alert">{galat}</div>}
  {pesan&&<div className="v2-success" role="status">{pesan}</div>}

  {mode==='keputusan'&&<>
  <h1>Keputusan potongan</h1>
  <p>Gunakan halaman ini hanya jika perlu mengubah potongan yang sudah dihitung sistem untuk seorang pendaftar. Pendaftar lain tidak perlu diproses admin satu per satu.</p>
  <div className="v2-potongan-langkah"><span>1. Operator memverifikasi</span><span>2. Sistem memilih potongan</span><span>3. Admin mengubah bila perlu</span></div>
  {calonMenunggu>0&&<p className="v2-note">{calonMenunggu} pendaftar Reguler masih menunggu verifikasi operator.</p>}
  {!calonSiap.length?<section className="v2-panel v2-potongan-kosong"><h2>Belum ada keputusan yang perlu dibuat</h2><p>Setelah ada pendaftar Reguler S1 dan operator memverifikasi dasar seleksi, calon tersebut dapat dipilih di sini jika admin perlu memberi pengecualian. Potongan bawaan tetap berjalan otomatis.</p><Link href="/admin">Kembali ke Pengaturan PMB</Link></section>:<section className="v2-panel v2-penetapan-calon">
   <h2>Ubah potongan seorang pendaftar</h2>
   <div className="v2-form">
    <label>Pendaftar
     <select value={pilihCalon} onChange={e=>{setPilihCalon(e.target.value);setPilihan('bawaan')}}>
      <option value="">Pilih pendaftar</option>
      {calonSiap.map(x=>
       <option key={x.id} value={x.id}>{x.nomor} · {x.nama} · {x.kode_prodi}</option>)}
     </select>
    </label>
    <label>Pilihan potongan
     <select value={pilihan} onChange={e=>setPilihan(e.target.value)} disabled={!p}>
      <option value="bawaan">{p?.rincian_biaya.nama_potongan_umum??'Potongan bawaan gelombang/prodi'} · {rp(p?.rincian_biaya.potongan_umum_asli)}</option>
      {aturanLayak.map(a=><option key={a.id} value={`aturan:${a.id}`}>{a.nama} · {a.jenis==='persen'?`${a.nilai}%`:rp(a.nilai)}</option>)}
      {skema.filter(x=>x.aktif).map(x=><option key={x.id} value={`khusus:${x.id}`}>Pengecualian: {x.nama} · {x.jenis==='persen'?`${x.nilai}%`:rp(x.nilai)}</option>)}
     </select>
    </label>
    <label>Alasan keputusan
     <input value={alasan} onChange={e=>setAlasan(e.target.value)} placeholder="Wajib jika admin menetapkan pilihan"/>
    </label>
   </div>
   {p&&<p>Saat ini: <b>{p.rincian_biaya.nama_potongan_khusus??p.rincian_biaya.nama_potongan_umum??'Potongan bawaan'}</b> · {rp(p.rincian_biaya.potongan_ipi)}. {!sudahDiverifikasi?'Operator belum memverifikasi dasar seleksi.':''}</p>}
   <button disabled={!p||!sudahDiverifikasi||sibuk} onClick={()=>void aksi(hitungPilihan)}>Pratinjau keputusan</button>
   {p&&pratinjau&&<div className="v2-first-bill">
    <div className="v2-scroll"><table><thead><tr><th>Komponen</th><th>Saat ini</th><th>Pilihan admin</th></tr></thead><tbody>
     {([['Potongan IPI','potongan_ipi'],['IPI setelah potongan','ipi_bersih'],['Tagihan kuliah pertama','tagihan_pertama'],['Total semester 1','semester_1']] as const).map(([label,key])=>
      <tr key={key}><th>{label}</th><td>{rp(p.rincian_biaya[key])}</td><td>{rp(pratinjau[key])}</td></tr>)}
    </tbody></table></div>
    <p className="v2-note">Biaya daftar tetap {rp(pratinjau.biaya_daftar)}. Tagihan yang sudah dikirim ke Keuangan memerlukan penyesuaian resmi.</p>
    <button className="v2-primary" disabled={sibuk||alasan.trim().length<5} onClick={()=>void aksi(tetapkan)}>Tetapkan pilihan</button>
   </div>}
  </section>}
  <details className="v2-panel"><summary>Riwayat keputusan potongan</summary>
   {!riwayatVersi.length?<p>Belum ada keputusan admin.</p>:<div className="v2-scroll"><table><thead><tr><th>Waktu</th><th>Pendaftar</th><th>Potongan sebelumnya</th><th>Potongan baru</th><th>Alasan</th></tr></thead><tbody>
    {riwayatVersi.map(x=><tr key={x.id}><td>{formatTanggalWaktuId(x.waktu)}</td><td>{calon.find(c=>c.id===x.pendaftaran_id)?.nama}</td><td>{rp(x.sebelum.potongan_ipi)}</td><td>{rp(x.sesudah.potongan_ipi)}</td><td>{x.alasan}</td></tr>)}
   </tbody></table></div>}
  </details>
  </>}

  {mode==='pengaturan'&&<>
  <h2>Skema pengecualian manual</h2>
  <p>Siapkan pilihan potongan khusus di sini. Skema yang disimpan belum mengubah biaya calon; penerapannya dilakukan saat memproses pendaftaran.</p>
  <section className="v2-panel v2-skema-manual">
   <h3>Kelola skema</h3>
   <p>Buat skema persen atau rupiah yang bisa dipilih pada penetapan per calon. Menyimpan skema belum mengubah biaya pendaftar.</p>
   <div className="v2-toolbar">
    <label>Skema tersimpan<select value={form.id} onChange={e=>pilihSkema(e.target.value)}><option value="">Skema baru</option>{skema.map(s=><option key={s.id} value={s.id}>{s.nama}{s.aktif?'':' · nonaktif'}</option>)}</select></label>
    <button onClick={()=>pilihSkema('')}>+ Skema baru</button>
    {form.id&&!edit&&<button onClick={()=>setEdit(true)}>Edit</button>}
   </div>
   <div className="v2-form v2-skema-grid">
    <label>Nama skema<input disabled={!edit||sibuk} value={form.nama} onChange={e=>setForm({...form,nama:e.target.value})} placeholder="Contoh: Prestasi khusus"/></label>
    <label>Bentuk potongan<select disabled={!edit||sibuk} value={form.jenis} onChange={e=>setForm({...form,jenis:e.target.value as Skema['jenis'],nilai:0})}><option value="persen">Persentase IPI</option><option value="nominal">Nominal rupiah</option></select></label>
    <label>Nilai potongan{form.jenis==='nominal'?<InputRupiah label="Nominal potongan IPI" nilai={form.nilai} disabled={!edit||sibuk} ubah={n=>setForm({...form,nilai:n??0})}/>:<input type="number" min="0.01" max="100" step="0.01" disabled={!edit||sibuk} value={form.nilai} onChange={e=>setForm({...form,nilai:Number(e.target.value)})}/>}</label>
    <label>Keterangan<input disabled={!edit||sibuk} value={form.keterangan} onChange={e=>setForm({...form,keterangan:e.target.value})}/></label>
   </div>
   <label className="v2-check"><input type="checkbox" disabled={!edit||sibuk} checked={form.aktif} onChange={e=>setForm({...form,aktif:e.target.checked})}/>Aktif untuk penetapan baru</label>
   <div className="v2-editor-actions"><button disabled={!edit||sibuk||form.nama.trim().length<3||form.nilai<=0||(form.jenis==='persen'&&form.nilai>100)} onClick={()=>void aksi(async()=>{
    const {data,error}=await db.rpc('simpan_skema_potongan_ipi',{p_id:form.id||null,p_nama:form.nama,p_jenis:form.jenis,p_nilai:form.nilai,p_keterangan:form.keterangan,p_aktif:form.aktif});
    if(error)throw Error(error.message);
    setForm({...form,id:data});setEdit(false);await muat();
    setPesan('Skema tersimpan. Belum berlaku untuk pendaftar mana pun.');
   })}>Simpan skema</button><button type="button" disabled={sibuk||!edit} onClick={()=>pilihSkema(form.id)}>Batal</button></div>
  </section>
  </>}
 </div>
}
