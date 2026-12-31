'use client';

import {useEffect,useMemo,useState} from 'react';
import {Check,Clock3,FileWarning,Minus} from 'lucide-react';
import type {createPmbClient} from '@/lib/supabase';
import {bacaBerkasTahap3,type BerkasTahap3} from '@/lib/berkas-calon';
import {peringkatBerkasKip} from '@/lib/urutan-berkas-kip';
import {BerkasTahap3Admin,lihatBerkas} from './BerkasTahap3';
import {DokumenPernyataanKipAdmin} from './DokumenPernyataanKipAdmin';
import styles from './PemeriksaanDokumenKipAdmin.module.css';

type Klien=ReturnType<typeof createPmbClient>;
type Calon={id:string;nomor:string;nama:string;nik:string|null;jenis_kip:'reguler'|'aspirasi'|null;status:string};
type Status=BerkasTahap3['status'];
const labelStatus:Record<Status,string>={belum_unggah:'Belum diunggah',menunggu:'Menunggu pemeriksaan',perbaiki:'Perlu perbaikan',sesuai:'Sesuai'};
const perHalaman=15;
type Syarat={jenis:string;nama:string;urutan:number};

function kelengkapanKip(daftar:BerkasTahap3[]){
 const wajib=daftar.filter(b=>b.wajib&&b.prioritas_kip==null);
 const sosial=daftar.filter(b=>b.prioritas_kip!=null);
 const total=wajib.length+(sosial.length?1:0);
 const sesuai=wajib.filter(b=>b.status==='sesuai').length+
  (sosial.some(b=>b.status==='sesuai')?1:0);
 return {sesuai,total};
}

function IkonStatus({status,nama}:{status:Status;nama:string}){
 const Ikon=status==='sesuai'?Check:status==='menunggu'?Clock3:status==='perbaiki'?FileWarning:Minus;
 return <span className={styles.status} data-status={status} title={`${nama}: ${labelStatus[status]}`} role="img" aria-label={`${nama}: ${labelStatus[status]}`}>
  <Ikon size={16} strokeWidth={status==='sesuai'?3:2} aria-hidden="true"/>
 </span>;
}

function BerkasPencalonan({db,tahun}:{db:Klien;tahun:number}){
 const [calon,setCalon]=useState<Calon[]>([]),[berkas,setBerkas]=useState<Record<string,BerkasTahap3[]>>({});
 const [syarat,setSyarat]=useState<Syarat[]>([]);
 const [jenis,setJenis]=useState('semua'),[cari,setCari]=useState(''),[status,setStatus]=useState('semua'),[halaman,setHalaman]=useState(0);
 const [buka,setBuka]=useState<string|null>(null),[versi,setVersi]=useState(0),[muat,setMuat]=useState(true),[muatFilter,setMuatFilter]=useState(false),[galat,setGalat]=useState('');
 useEffect(()=>{let hidup=true;setMuat(true);setGalat('');
  void db.rpc('rekap_pencalonan_kip_pmb',{p_tahun:tahun}).then(({data,error})=>{
   if(!hidup)return;if(error)setGalat(error.message);else setCalon(Array.isArray(data)?data as Calon[]:[]);setMuat(false);
  });return()=>{hidup=false};
 },[db,tahun,versi]);
 useEffect(()=>{let hidup=true;
  void (async()=>{
   const konfigurasi=await db.from('konfigurasi_pmb').select('id').eq('status','terbit')
    .eq('tahun_akademik_mulai',tahun).eq('semester_masuk','ganjil').maybeSingle();
   if(konfigurasi.error)throw Error(konfigurasi.error.message);
   if(!konfigurasi.data){if(hidup)setSyarat([]);return}
   const hasil=await db.from('persyaratan_pmb').select('jenis,nama,urutan').eq('konfigurasi_id',konfigurasi.data.id)
    .eq('tahap',4).eq('aktif',true).order('urutan');
   if(hasil.error)throw Error(hasil.error.message);
   const unik=new Map<string,Syarat>();
   for(const item of hasil.data??[])if(!unik.has(item.jenis))unik.set(item.jenis,item);
   const daftar=[...unik.values()].sort((a,b)=>
    peringkatBerkasKip(a.jenis)-peringkatBerkasKip(b.jenis)||a.urutan-b.urutan);
   if(hidup)setSyarat(daftar);
  })().catch(e=>{if(hidup)setGalat(e instanceof Error?e.message:'Daftar syarat KIP belum dapat dimuat.')});
  return()=>{hidup=false};
 },[db,tahun,versi]);
 const terfilter=useMemo(()=>calon.filter(c=>(jenis==='semua'||c.jenis_kip===jenis)&&c.status!=='mundur'
  &&(`${c.nama} ${c.nomor} ${c.nik??''}`).toLocaleLowerCase('id').includes(cari.trim().toLocaleLowerCase('id'))),[calon,jenis,cari]);
 const terlihat=useMemo(()=>terfilter.filter(c=>{
  if(status==='semua')return true;
  const daftar=berkas[c.id];if(!daftar)return true;
  if(status==='selesai'){
   const {sesuai,total}=kelengkapanKip(daftar);
   return total>0&&sesuai===total;
  }
  return daftar.some(b=>b.status===status);
 }),[terfilter,berkas,status]);
 const pages=Math.max(1,Math.ceil(terlihat.length/perHalaman)),safe=Math.min(halaman,pages-1);
 const rows=terlihat.slice(safe*perHalaman,(safe+1)*perHalaman);
 const ids=rows.map(c=>c.id).join(',');
 const semuaIds=terfilter.map(c=>c.id).join(',');
 useEffect(()=>{if(status==='semua'){setMuatFilter(false);return}
  let hidup=true;const belum=terfilter.filter(c=>!berkas[c.id]);if(!belum.length){setMuatFilter(false);return}
  setMuatFilter(true);
  void (async()=>{const hasil:Record<string,BerkasTahap3[]>={};for(let i=0;i<belum.length;i+=perHalaman){
   const batch=await Promise.all(belum.slice(i,i+perHalaman).map(async c=>[c.id,await bacaBerkasTahap3(db,c.id,true)] as const));
   Object.assign(hasil,Object.fromEntries(batch));
  }if(hidup)setBerkas(old=>({...old,...hasil}));})().catch(e=>{if(hidup)setGalat(e instanceof Error?e.message:'Status berkas belum dapat dimuat.')}).finally(()=>{if(hidup)setMuatFilter(false)});
  return()=>{hidup=false};
 // Daftar ID berubah saat pencarian atau jenis berubah; status dibaca untuk seluruh hasil filter.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[db,status,semuaIds,versi]);
 useEffect(()=>{if(status!=='semua')return;let hidup=true;const belum=rows.filter(c=>!berkas[c.id]);if(!belum.length)return;
  void Promise.all(belum.map(async c=>({id:c.id,daftar:await bacaBerkasTahap3(db,c.id,true)}))).then(hasil=>{
   if(hidup)setBerkas(old=>({...old,...Object.fromEntries(hasil.map(h=>[h.id,h.daftar]))}));
  }).catch(e=>{if(hidup)setGalat(e instanceof Error?e.message:'Berkas belum dapat dimuat.')});
  return()=>{hidup=false};
 // Hanya calon pada halaman aktif yang dibaca; maksimal 15 permintaan.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[db,ids,versi,status]);
 function muatUlang(){setBerkas({});setVersi(v=>v+1)}
 return <section className={styles.section} aria-label="Pemeriksaan berkas Khusus KIP">
  <div className={styles.heading}><div><h2>Berkas Khusus KIP</h2><p>Semua calon yang sudah dicalonkan. Ikon abu-abu berarti belum diunggah; ikon berwarna dapat diklik untuk melihat berkas.</p></div>
   <button type="button" onClick={muatUlang} disabled={muat}>Muat ulang</button></div>
  <div className={styles.filter}>
   <label>Jenis KIP<select value={jenis} onChange={e=>{setJenis(e.target.value);setHalaman(0);setBuka(null)}}><option value="semua">Semua jenis</option><option value="reguler">Reguler</option><option value="aspirasi">Aspirasi</option></select></label>
   <label>Status<select value={status} onChange={e=>{setStatus(e.target.value);setHalaman(0);setBuka(null)}}><option value="semua">Semua</option><option value="belum_unggah">Belum diunggah</option><option value="menunggu">Menunggu pemeriksaan</option><option value="perbaiki">Perlu perbaikan</option><option value="selesai">Syarat wajib dan satu bukti sosial sesuai</option></select></label>
   <label>Cari calon<input type="search" value={cari} onChange={e=>{setCari(e.target.value);setHalaman(0)}} placeholder="Nama, nomor PMB, atau NIK"/></label>
  </div>
  {galat&&<p role="alert" className="v2-error">{galat}</p>}
  <p className="v2-note">Bukti desil atau penghasilan + SKTM cukup salah satu. Desil 1–4 diprioritaskan. Rapor KIP harus lengkap mulai dari sampul, terpisah dari rapor pendaftaran PMB.</p>
  {syarat.length>0&&<div className={styles.syaratLegenda} aria-label="Legenda nomor syarat KIP">
   {syarat.map((item,i)=><span key={item.jenis}><b>{i+1}.</b> {item.jenis==='kip_pasca_kartu_peserta'?'Kartu KIP':item.nama}</span>)}
  </div>}
  {muat||muatFilter?<p role="status">Memuat status berkas KIP…</p>:!rows.length?<p>Belum ada calon KIP sesuai filter.</p>:<>
   <p className="v2-note">{terlihat.length} calon · {rows.length} ditampilkan · TA {tahun}/{tahun+1}. Klik nama untuk memeriksa semua berkas.</p>
   <table className={styles.table}><colgroup><col style={{width:'9%'}}/><col style={{width:'18%'}}/><col style={{width:'14%'}}/><col style={{width:'9%'}}/><col style={{width:'10%'}}/>
    {syarat.map(item=><col key={item.jenis} style={{width:`${40/Math.max(1,syarat.length)}%`}}/>)}</colgroup>
    <thead><tr><th scope="col">No. PMB</th><th scope="col">Nama calon</th><th scope="col">NIK</th><th scope="col">Jenis KIP</th><th scope="col">Kelengkapan</th>{syarat.map((item,i)=><th scope="col" key={item.jenis} title={item.nama}>{i+1}</th>)}</tr></thead>
    <tbody>{rows.map(c=>{const dok=berkas[c.id],kelengkapan=dok?kelengkapanKip(dok):null;
     return <tr key={c.id}><td data-label="No. PMB">{c.nomor}</td><th scope="row" data-label="Nama calon"><button type="button" className={styles.nama} aria-expanded={buka===c.id} onClick={()=>setBuka(buka===c.id?null:c.id)}>{c.nama}</button></th>
      <td data-label="NIK">{c.nik||'—'}</td><td data-label="Jenis KIP">{c.jenis_kip==='aspirasi'?'Aspirasi':'Reguler'}</td>
      <td data-label="Kelengkapan">{kelengkapan?`${kelengkapan.sesuai}/${kelengkapan.total} syarat terpenuhi`:'Memuat…'}</td>
      {syarat.map((item,i)=>{const b=dok?.find(berkas=>berkas.jenis===item.jenis);return <td key={item.jenis} data-label={String(i+1)} className={styles.syaratCell}>
       {b?.berkas_id?<button type="button" className={styles.statusButton} title={`Lihat ${b.nama} · ${labelStatus[b.status]}`}
        aria-label={`Lihat berkas ${b.nama} milik ${c.nama} · ${labelStatus[b.status]}`} onClick={()=>void lihatBerkas(db,b).catch(e=>setGalat(e instanceof Error?e.message:'Berkas belum dapat dibuka.'))}>
        <IkonStatus status={b.status} nama={b.nama}/></button>:<IkonStatus status="belum_unggah" nama={item.nama}/>}
      </td>})}</tr>})}</tbody></table>
   {rows.filter(c=>c.id===buka).map(c=><div key={c.id} className={styles.detail}><h3>{c.nama} · {c.nomor}</h3><div className={styles.legend}>Status per berkas: {berkas[c.id]&&[...berkas[c.id]].sort((a,b)=>peringkatBerkasKip(a.jenis)-peringkatBerkasKip(b.jenis)).map(b=><span key={b.jenis}><IkonStatus status={b.status} nama={b.nama}/>{b.nama}</span>)}</div>
    <BerkasTahap3Admin key={`${c.id}-${versi}`} db={db} id={c.id} kip bisaPeriksa={c.status==='dicalonkan'} onChange={muatUlang}/></div>)}
   {pages>1&&<div className={styles.pagination}><span>Halaman {safe+1} dari {pages}</span><button type="button" disabled={safe===0} onClick={()=>{setHalaman(safe-1);setBuka(null)}}>Sebelumnya</button><button type="button" disabled={safe===pages-1} onClick={()=>{setHalaman(safe+1);setBuka(null)}}>Berikutnya</button></div>}
  </>}
 </section>;
}

export function PemeriksaanDokumenKipAdmin({db,tahun}:{db:Klien;tahun:number}){
 const [bagian,setBagian]=useState<'berkas'|'surat'>('berkas');
 return <div className={styles.wrapper}><div role="tablist" aria-label="Jenis dokumen KIP" className={styles.tabs}>
  <button type="button" role="tab" aria-selected={bagian==='berkas'} onClick={()=>setBagian('berkas')}>Berkas setelah pencalonan</button>
  <button type="button" role="tab" aria-selected={bagian==='surat'} onClick={()=>setBagian('surat')}>Surat setelah NIM</button>
 </div>{bagian==='berkas'?<BerkasPencalonan db={db} tahun={tahun}/>:<DokumenPernyataanKipAdmin db={db} tahun={tahun}/>}</div>;
}

