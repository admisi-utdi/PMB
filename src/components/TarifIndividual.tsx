'use client';

import {useEffect,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {InputRupiah,formatNominal} from './InputRupiah';
import styles from './TarifIndividual.module.css';

type Cara='bulanan'|'semesteran'|'sekaligus';
type Basis='sekali'|'semester';
type Komponen={nama:string;basis:Basis;nominal:number};
export type Ketetapan={cara:Cara;periode_awal:number;komponen:Komponen[];ditetapkan_pada:string;lulus_pada?:string};
const caraLabel={bulanan:'Bulanan',semesteran:'Semesteran',sekaligus:'Sekaligus'};
const rupiah=(n:number)=>'Rp'+formatNominal(n);
function biayaAwal(item:Komponen,cara:Cara,jumlah:number){
 return cara==='bulanan'&&item.basis==='semester'?Math.floor(item.nominal*jumlah/6):item.nominal;
}
function periodeLabel(cara:Cara,periode:number){
 return cara==='bulanan'?'Bulan '+periode:'Semester '+periode;
}

export function RingkasanIndividual({plan}:{plan:Ketetapan}){
 const awal=plan.komponen.reduce((sum,item)=>sum+biayaAwal(item,plan.cara,plan.periode_awal),0);
 return <section className={styles.summary}><h3>Ketetapan biaya khusus</h3>
  <p>{caraLabel[plan.cara]} · {plan.lulus_pada?'Selesai (lulus)':'Berlaku sampai lulus'}</p>
  <dl>{plan.komponen.map(item=><div key={item.nama}><dt>{item.nama}</dt><dd>{rupiah(item.nominal)} {item.basis==='semester'?'per semester':'sekali bayar'}</dd></div>)}
   <div><dt><strong>Tagihan pertama{plan.cara==='bulanan'?' ('+plan.periode_awal+' bulan)':''}</strong></dt><dd><strong>{rupiah(awal)}</strong></dd></div>
  </dl></section>;
}

async function bacaPdf(file:File){
 if(file.size>2097152||!file.size)throw Error('Pilih PDF maksimal 2 MB.');
 return new Promise<string>((resolve,reject)=>{
  const reader=new FileReader();reader.onerror=()=>reject(Error('Memo gagal dibaca.'));
  reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(file);
 });
}

export function AdminTarifIndividual({id,nomor,plan,diterima,periodeTerakhir,selesai,normalAwal,onEditingChange}:{normalAwal:number;nomor:string;onEditingChange:(value:boolean)=>void;id:string;plan?:Ketetapan;diterima:boolean;periodeTerakhir:number;selesai:()=>Promise<void>}){
 const [db]=useState(createPmbClient),[cara,setCara]=useState<Cara>('bulanan'),[tiga,setTiga]=useState(true);
 const [items,setItems]=useState<Komponen[]>([{nama:'IPI',basis:'sekali',nominal:0},{nama:'SPP',basis:'semester',nominal:0},{nama:'Biaya SKS',basis:'semester',nominal:0},{nama:'Dana kemahasiswaan',basis:'sekali',nominal:0}]);
 const [file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[pesan,setPesan]=useState(''),[konfirmasi,setKonfirmasi]=useState(false);
 const [khusus,setKhusus]=useState(false),[alasan,setAlasan]=useState('');
 useEffect(()=>{onEditingChange(khusus&&!plan&&!diterima);},[khusus,plan,diterima,onEditingChange]);
 const [setujuNol,setSetujuNol]=useState(false);
 const [koreksi,setKoreksi]=useState(false),[setujuKoreksi,setSetujuKoreksi]=useState(false);
 const [pratinjau,setPratinjau]=useState<{sidik:string;tagihan_awal_lama:number;tagihan_awal_baru:number;tersedia:number;dialihkan:number;kekurangan:number;kelebihan:number;tagihan:{jenis:string;urutan:number;nominal_lama:number;nominal:number;kredit_pengalihan:number}[]}|null>(null);
 useEffect(()=>{setPratinjau(null);setSetujuKoreksi(false)},[cara,tiga,items,file,alasan]);
 function bukaKoreksi(){if(!plan)return;setCara(plan.cara);setTiga(plan.periode_awal===3);setItems(plan.komponen.map(x=>({...x})));setAlasan('');setFile(null);setError('');setPesan('');setKoreksi(true);setPratinjau(null)}
 async function prosesKoreksi(simpan=false){
  if(!file)throw Error('Unggah memo koreksi PDF terlebih dahulu.');
  const {data:{session}}=await db.auth.getSession();if(!session)throw Error('Silakan masuk kembali.');
  const response=await fetch('/api/admin/koreksi-tarif-khusus',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({data:{id,cara,tiga_bulan:cara==='bulanan'&&tiga,komponen:efektif,alasan:alasan.trim(),konfirmasi:setujuKoreksi},memo:await bacaPdf(file),pratinjau:!simpan,sidik:simpan?pratinjau?.sidik:null})});
  const result=await response.json();if(!response.ok)throw Error(result.pesan??'Koreksi belum dapat diproses.');
  if(!simpan){setPratinjau(result.hasil);setSetujuKoreksi(false);return}
  setKoreksi(false);setPratinjau(null);await selesai();
  void fetch('/api/berkas/rapikan',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({pendaftaran_id:id})}).catch(()=>{});
  try{await sinkronMemo();setPesan('Koreksi tarif tersimpan. Pembayaran dialihkan, transaksi dan memo lama tetap tersimpan. Surat diperbarui melalui antrean.')}
  catch{setPesan('Koreksi tarif tersimpan. Klik Sinkronkan memo ke Drive untuk menyalin memo terbaru. Transaksi dan memo lama tetap tersimpan.')}
 }
 const jumlah=cara==='bulanan'&&tiga?3:1;
 const efektif=items.map(item=>({...item,nama:item.nama.trim(),basis:cara==='sekaligus'?'sekali' as const:item.basis}));
 const total=efektif.reduce((sum,item)=>sum+biayaAwal(item,cara,jumlah),0);
 const berikutnya=Math.max(periodeTerakhir,plan?.periode_awal??0)+1;
 function ubah(index:number,patch:Partial<Komponen>){setItems(old=>old.map((item,i)=>i===index?{...item,...patch}:item))}
 async function aksi(fn:()=>Promise<void>){if(busy)return;setBusy(true);setPesan('');setError('');try{await fn()}catch(e){setError(e instanceof Error?e.message:'Perubahan gagal disimpan.')}finally{setBusy(false)}}
 async function simpan(){
  if(diterima)throw Error('Biaya khusus terkunci setelah calon diterima.');
  if(alasan.trim().length<10)throw Error('Isi alasan sesuai memo, minimal 10 karakter.');
  if(!file)throw Error('Unggah memo pendukung terlebih dahulu.');
  if(!efektif.length||efektif.some(x=>!x.nama||x.nominal>9999999999))throw Error('Periksa nama dan nominal setiap komponen.');
  if(new Set(efektif.map(x=>x.nama.toLowerCase())).size!==efektif.length)throw Error('Nama komponen harus berbeda.');
  const {error}=await db.rpc('tetapkan_biaya_khusus_calon',{p_alasan:alasan.trim(),p_id:id,p_cara:cara,p_tiga_bulan:cara==='bulanan'&&tiga,p_komponen:efektif,p_memo:await bacaPdf(file)});
  if(error)throw Error(error.message);
  // The ketetapan is already committed. Refresh even if Drive needs a retry.
  await selesai();
  try{await sinkronMemo()}catch(e){throw Error('Ketetapan tersimpan. '+(e instanceof Error?e.message:'Memo belum tersalin ke Drive.')+' Klik Sinkronkan memo ke Drive untuk mencoba lagi.')}
 }
 async function sinkronMemo(){
  const {data:{session}}=await db.auth.getSession();
  if(!session)throw Error('Silakan masuk kembali.');
  const response=await fetch('/api/admin/memo-khusus',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({pendaftaran_id:id})});
  const result=await response.json();
  if(!response.ok)throw Error(result.pesan??'Memo belum tersalin ke Drive.');
  setPesan(`Memo tersimpan di folder calon sebagai ${nomor} - MEMO KHUSUS.pdf.`);
 }
 async function unduh(){
  const {data,error}=await db.rpc('memo_tarif_individual',{p_id:id});if(error||!data)throw Error(error?.message??'Memo tidak ditemukan.');
  const url=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:'application/pdf'}));
  const a=document.createElement('a');a.href=url;a.download=nomor+' - MEMO KHUSUS.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 }
 return <section className={styles.panel} aria-label="Biaya calon">
  <h3>{plan?'Biaya khusus calon':'Penetapan biaya calon'}</h3>
  {!plan&&<><p>Biaya normal mengikuti rincian di atas. Tagihan registrasi pertama: <strong>{rupiah(normalAwal)}</strong>.</p>
  <label className="v2-check"><input type="checkbox" checked={khusus&&!diterima} disabled={busy||diterima} onChange={e=>setKhusus(e.target.checked)}/>Biaya khusus</label>
  {diterima&&<small>Biaya khusus terkunci karena calon sudah DITERIMA.</small>}
  {khusus&&!diterima&&<p>Isi biaya sesuai memo Rektor atau Yayasan UTDI. Simpan ketetapan sebelum menetapkan calon diterima. Hapus centang untuk tetap memakai biaya normal.</p>}</>}
  {plan&&<><div className="v2-toolbar"><button disabled={busy} onClick={()=>void aksi(unduh)}>Unduh memo PDF</button><button disabled={busy} onClick={()=>void aksi(sinkronMemo)}>Sinkronkan memo ke Drive</button>
   {diterima&&!plan.lulus_pada&&!koreksi&&<button type="button" disabled={busy} onClick={bukaKoreksi}>Koreksi biaya khusus</button>}
  </div><details className={styles.advanced}><summary>Penagihan lanjutan</summary><p>Kelulusan di sini berarti <strong>lulus kuliah</strong>, bukan diterima PMB. Dicatat untuk menghentikan penerbitan tagihan berikutnya.</p><div className="v2-toolbar">
   {diterima&&!plan.lulus_pada&&<>{plan.cara!=='sekaligus'&&plan.komponen.some(x=>x.basis==='semester'&&x.nominal>0)&&<button disabled={busy} onClick={()=>void aksi(async()=>{
    const {error}=await db.rpc('tagih_periode_individual',{p_id:id,p_periode:berikutnya});if(error)throw Error(error.message);await selesai();setPesan('Tagihan tersimpan.');
   })}>Terbitkan tagihan {periodeLabel(plan.cara,berikutnya).toLowerCase()}</button>}
   {konfirmasi?<><p>Mahasiswa sudah lulus kuliah dan penagihan berikutnya akan dihentikan?</p><button disabled={busy} onClick={()=>void aksi(async()=>{
    const {error}=await db.rpc('selesaikan_tarif_individual',{p_id:id});if(error)throw Error(error.message);await selesai();setKonfirmasi(false);
   })}>Ya, catat lulus kuliah</button><button disabled={busy} onClick={()=>setKonfirmasi(false)}>Batal</button></>:<button disabled={busy} onClick={()=>setKonfirmasi(true)}>Catat lulus kuliah</button>}</>}
  </div></details></>}
  {(koreksi||!plan&&khusus&&!diterima)&&<fieldset disabled={busy} className={styles.form}><legend>{koreksi?'Koreksi tarif sesuai memo':'Tarif sesuai memo'}</legend>
   <p>Ketetapan berlaku untuk calon ini sampai lulus. Biaya pendaftaran tetap mengikuti tagihan awal.</p>
   {koreksi&&<p>Perubahan tagihan kuliah yang sudah terbit dihitung ulang di pratinjau. Jika tagihan lanjutan sudah terbit, cara bayar dan cakupan tagihan awal tetap; nominal komponen masih dapat dikoreksi.</p>}
   <label>Cara bayar<select value={cara} onChange={e=>setCara(e.target.value as Cara)}>{Object.entries(caraLabel).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
   {cara==='bulanan'&&<label className="v2-check"><input type="checkbox" checked={tiga} onChange={e=>setTiga(e.target.checked)}/>Tagih 3 bulan pada awal registrasi</label>}
   <div className={styles.paymentHelp}>
    <p>{cara==='sekaligus'?'Masukkan total tiap komponen untuk seluruh masa studi.':cara==='bulanan'?<>Isi nominal <strong>Per semester</strong>, lalu sistem membaginya menjadi 6 bulan. Contoh: SPP Rp600.000 ÷ 6 = Rp100.000/bulan; tagihan {jumlah} bulan = <strong>{rupiah(100000*jumlah)}</strong>, sebelum biaya sekali bayar.</>:'Komponen per semester ditagih setiap semester. Komponen sekali bayar masuk tagihan pertama.'}</p>
    <div className={styles.initialTotal} role="status" aria-live="polite" aria-label="Total tagihan awal">
     <span>Total tagihan awal{cara==='bulanan'?' ('+jumlah+' bulan)':''}</span><strong>{rupiah(total)}</strong>
     <small>{rupiah(efektif.filter(x=>x.basis==='semester').reduce((sum,item)=>sum+biayaAwal(item,cara,jumlah),0))} biaya berkala + {rupiah(efektif.filter(x=>x.basis==='sekali').reduce((sum,item)=>sum+item.nominal,0))} biaya sekali bayar.</small>
    </div>
   </div>
   {items.map((item,i)=><div key={i} className={styles.row}><label>Komponen<input aria-label={'Nama komponen '+(i+1)} maxLength={80} value={item.nama} onChange={e=>ubah(i,{nama:e.target.value})}/></label>
    <label>Dasar nominal<select disabled={cara==='sekaligus'} value={efektif[i].basis} onChange={e=>ubah(i,{basis:e.target.value as Basis})}><option value="sekali">Sekali bayar</option><option value="semester">Per semester</option></select></label>
    <label>Nominal (Rp)<InputRupiah label={'Nominal '+(item.nama||'komponen '+(i+1))} nilai={item.nominal} ubah={n=>ubah(i,{nominal:n??0})}/></label><button aria-label={'Hapus komponen '+(i+1)} onClick={()=>setItems(old=>old.filter((_,j)=>j!==i))}>Hapus</button></div>)}
   <div><button disabled={items.length>=20} onClick={()=>setItems(old=>[...old,{nama:'',nominal:0,basis:'sekali'}])}>Tambah komponen</button></div>
   <label>Alasan biaya khusus *<textarea maxLength={2000} value={alasan} onChange={e=>setAlasan(e.target.value)} placeholder="Dasar keputusan dan nomor/tanggal memo Rektor atau Yayasan UTDI"/></label>
   <label>Memo pendukung (PDF, maksimal 2 MB)<input type="file" accept="application/pdf,.pdf" onChange={e=>setFile(e.target.files?.[0]??null)}/></label>
   <small>Alasan dicatat dalam riwayat calon. Memo disimpan di folder induk calon dengan nama {nomor} - MEMO KHUSUS.pdf.</small>
   <strong>Tagihan pertama{cara==='bulanan'?' ('+jumlah+' bulan)':''} · {rupiah(total)}</strong>
   {total===0&&<label className="v2-check"><input type="checkbox" checked={setujuNol} onChange={e=>setSetujuNol(e.target.checked)}/>Memo menetapkan tagihan pertama Rp0</label>}
   <div className="v2-toolbar"><button className="v2-primary" disabled={!file||alasan.trim().length<10||!items.length||total===0&&!setujuNol} onClick={()=>void aksi(koreksi?()=>prosesKoreksi():simpan)}>{koreksi?'Pratinjau koreksi tarif':'Simpan ketetapan dan memo'}</button>{koreksi&&<button type="button" onClick={()=>{setKoreksi(false);setPratinjau(null);setError('')}}>Batal koreksi</button>}</div>
   {koreksi&&pratinjau&&<section className={styles.paymentHelp} aria-label="Pratinjau koreksi tarif"><h4>Pratinjau koreksi biaya khusus</h4><p>Tagihan awal: <strong>{rupiah(pratinjau.tagihan_awal_lama)} → {rupiah(pratinjau.tagihan_awal_baru)}</strong></p><ul>{pratinjau.tagihan.map(t=><li key={t.jenis+t.urutan}>{t.jenis==='kuliah_pertama'?'Registrasi pertama':periodeLabel(cara,t.urutan)}: {rupiah(t.nominal_lama)} → {rupiah(t.nominal)} · {t.nominal===t.nominal_lama?'Tetap':`${t.nominal>t.nominal_lama?'Naik':'Turun'} ${rupiah(Math.abs(t.nominal-t.nominal_lama))}`}</li>)}</ul><p>Pembayaran kuliah tersedia: <b>{rupiah(pratinjau.tersedia)}</b> · dialihkan: <b>{rupiah(pratinjau.dialihkan)}</b></p><p>Kekurangan: <b>{rupiah(pratinjau.kekurangan)}</b> · kelebihan/saldo untuk keputusan Keuangan: <b>{rupiah(pratinjau.kelebihan)}</b></p><label className={styles.confirm}><input type="checkbox" checked={setujuKoreksi} onChange={e=>setSetujuKoreksi(e.target.checked)}/><span>Saya sudah merekonsiliasi dengan Keuangan dan memastikan nomor pembayaran lama dinonaktifkan jika ada. Ini pengalihan pencatatan, bukan refund tunai.</span></label><button type="button" className="v2-primary" disabled={!setujuKoreksi} onClick={()=>void aksi(()=>prosesKoreksi(true))}>Simpan koreksi tarif</button></section>}
  </fieldset>}
  {error&&<p role="alert" className="v2-error">{error}</p>}{pesan&&<p role="status">{pesan}</p>}
 </section>;
}
