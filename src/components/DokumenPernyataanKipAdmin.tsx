'use client';
import {useEffect,useMemo,useState} from 'react';
import type {createPmbClient} from '@/lib/supabase';
import {pdfPernyataanKip,labelSuratKip,type DokumenKipCalon,type JenisSuratKip} from '@/lib/pdf-pernyataan-kip';
import {useOrbitBusy} from './OrbitDot';
import {useToast} from './Toast';
import {Check,Clock3,Download,Eye,FileWarning,Minus} from 'lucide-react';
import {MenuAksi} from './MenuAksi';
import styles from './LampiranSkKip.module.css';

type Klien=ReturnType<typeof createPmbClient>;
const jenisSurat:JenisSuratKip[]=['tidak_mundur','mahasiswa','orang_tua'];
const status=(c:DokumenKipCalon,j:JenisSuratKip)=>c[`status_${j}`]||'Belum diunggah';
function StatusSurat({calon,jenis}:{calon:DokumenKipCalon;jenis:JenisSuratKip}){
 const nilai=status(calon,jenis);
 const Ikon=nilai==='sesuai'?Check:nilai==='menunggu'?Clock3:nilai==='perbaiki'?FileWarning:Minus;
 const teks=nilai==='sesuai'?'Sesuai':nilai==='menunggu'?'Menunggu pemeriksaan':nilai==='perbaiki'?'Perlu perbaikan':'Belum diunggah';
 return <span className={styles.ikonStatus} data-status={nilai} title={`${labelSuratKip[jenis]}: ${teks}`} role="img" aria-label={`${labelSuratKip[jenis]}: ${teks}`}><Ikon size={17} strokeWidth={nilai==='sesuai'?3:2} aria-hidden="true"/></span>;
}

export function DokumenPernyataanKipAdmin({db,tahun}:{db:Klien;tahun:number}){
 const toast=useToast();
 const [data,setData]=useState<DokumenKipCalon[]>([]),[jenis,setJenis]=useState<'reguler'|'aspirasi'>('reguler');
 const [cari,setCari]=useState(''),[tampilkan,setTampilkan]=useState('semua'),[halaman,setHalaman]=useState(0),[pilihan,setPilihan]=useState<Set<string>>(()=>new Set());
 const [buka,setBuka]=useState<string|null>(null),[catatan,setCatatan]=useState<Record<string,string>>({});
 const [versi,setVersi]=useState(0),[muat,setMuat]=useState(true),[galat,setGalat]=useState('');
 const [sibuk,setSibuk]=useOrbitBusy('Memproses dokumen KIP…');
 useEffect(()=>{let hidup=true;setMuat(true);setGalat('');
  void db.rpc('data_dokumen_pernyataan_kip_pmb',{p_tahun:tahun,p_id:null}).then(({data:hasil,error})=>{
   if(!hidup)return;if(error)setGalat(error.message);else setData(Array.isArray(hasil)?hasil as DokumenKipCalon[]:[]);setMuat(false);
  });return()=>{hidup=false};
 },[db,tahun,versi]);
 const semua=useMemo(()=>data.filter(c=>c.jenis_kip===jenis&&(c.nama+' '+c.nomor+' '+(c.nik??'')+' '+c.prodi).toLocaleLowerCase('id').includes(cari.trim().toLocaleLowerCase('id'))),[data,jenis,cari]);
 const tampil=useMemo(()=>semua.filter(c=>tampilkan==='semua'||(tampilkan==='selesai'?jenisSurat.every(j=>status(c,j)==='sesuai'):jenisSurat.some(j=>status(c,j)===tampilkan))),[semua,tampilkan]);
 const jumlah=(s:string)=>semua.reduce((n,c)=>n+jenisSurat.filter(j=>status(c,j)===s).length,0);
 const terpilih=tampil.filter(c=>pilihan.has(c.id));
 const pages=Math.max(1,Math.ceil(tampil.length/15)),safe=Math.min(halaman,pages-1),rows=tampil.slice(safe*15,(safe+1)*15);
 function pilih(id:string,on:boolean){setPilihan(before=>{const n=new Set(before);if(on)n.add(id);else n.delete(id);return n})}
 async function unduh(calon:DokumenKipCalon[],j:JenisSuratKip){if(sibuk||!calon.length)return;setSibuk(true);setGalat('');
  try{const bytes=await pdfPernyataanKip(calon,j);const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}));
   const a=document.createElement('a');a.href=url;a.download=`Surat_KIP_${j}_${tahun}-${tahun+1}_${calon.length===1?calon[0].nomor:`${jenis}_${calon.length}_calon`}.pdf`;
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60_000);
   toast('sukses',`${calon.length} surat ${labelSuratKip[j]} diunduh.`);
  }catch(e){setGalat(e instanceof Error?e.message:'PDF belum dapat dibuat.')}finally{setSibuk(false)}
 }
 async function lihat(id:string){const tab=window.open('about:blank','_blank');if(!tab){setGalat('Izinkan tab baru untuk melihat PDF.');return}
  tab.opener=null;tab.document.body.textContent='Memuat surat…';
  try{const {data:{session}}=await db.auth.getSession();if(!session)throw Error('Sesi berakhir.');
   const res=await fetch('/api/kip/surat/berkas?id='+encodeURIComponent(id),{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'});
   if(!res.ok)throw Error('PDF belum dapat dibuka.');const url=URL.createObjectURL(await res.blob());tab.location.replace(url);
   const timer=setInterval(()=>{if(tab.closed){URL.revokeObjectURL(url);clearInterval(timer)}},1000);
  }catch(e){tab.close();setGalat(e instanceof Error?e.message:'PDF belum dapat dibuka.')}
 }
 async function periksa(c:DokumenKipCalon,j:JenisSuratKip,hasil:'sesuai'|'perbaiki'){
  const id=c[`id_${j}`],revisi=c[`revisi_${j}`],note=catatan[c.id+j]?.trim()??'';if(!id||!revisi)return;
  if(hasil==='perbaiki'&&note.length<3){setGalat('Isi catatan perbaikan minimal tiga karakter.');return}
  setSibuk(true);setGalat('');try{const {error}=await db.rpc('periksa_dokumen_pernyataan_kip_pmb',
   {p_berkas:id,p_revisi:revisi,p_status:hasil,p_catatan:note});if(error)throw Error(error.message);
   toast('sukses',hasil==='sesuai'?'Surat ditandai sesuai.':'Catatan perbaikan tersimpan.');
   if(hasil==='sesuai'&&jenisSurat.every(k=>k===j||status(c,k)==='sesuai'))setBuka(null);
   setVersi(v=>v+1);
  }catch(e){setGalat(e instanceof Error?e.message:'Pemeriksaan belum berhasil.')}finally{setSibuk(false)}
 }
 return <section className={'v2-panel '+styles.panel} aria-label="Dokumen pernyataan KIP Admin">
  <div className={styles.kepala}><div><h2>Dokumen pernyataan KIP</h2><p>Sesudah NIM terbit, calon mengunggah surat bertanda tangan. Buka Verifikasi untuk melihat PDF, menyetujui, atau meminta perbaikan.</p></div>
   <button type="button" onClick={()=>setVersi(v=>v+1)} disabled={muat}>Muat ulang</button></div>
  <div className={styles.filter}><label>Jenis KIP<select value={jenis} onChange={e=>{setJenis(e.target.value as typeof jenis);setPilihan(new Set());setHalaman(0);setBuka(null)}}>
   <option value="reguler">Reguler</option><option value="aspirasi">Aspirasi</option></select></label>
   <label>Tampilkan<select value={tampilkan} onChange={e=>{setTampilkan(e.target.value);setPilihan(new Set());setHalaman(0);setBuka(null)}}>
    <option value="semua">Semua</option><option value="Belum diunggah">Belum diunggah</option><option value="menunggu">Perlu verifikasi</option><option value="perbaiki">Perlu perbaikan</option><option value="selesai">Semua surat sesuai</option></select></label>
   <label>Cari calon<input type="search" value={cari} onChange={e=>{setCari(e.target.value);setHalaman(0)}} placeholder="Nama, NIK, No. PMB, atau prodi"/></label></div>
  <div className={styles.unduhBaris}><button type="button" disabled={muat||!tampil.length} onClick={()=>setPilihan(new Set(tampil.map(c=>c.id)))}>Pilih semua ({tampil.length})</button>
   <button type="button" disabled={!pilihan.size} onClick={()=>setPilihan(new Set())}>Kosongkan pilihan</button>
   {jenisSurat.map(j=><button key={j} type="button" className="v2-primary" disabled={muat||sibuk||!terpilih.length}
    title={'Unduh gabungan · '+labelSuratKip[j]} aria-label={'Unduh gabungan · '+labelSuratKip[j]+' ('+terpilih.length+')'}
    onClick={()=>void unduh(terpilih,j)}>↓ {j==='tidak_mundur'?'Tidak Mundur':j==='mahasiswa'?'Mahasiswa':'Orang Tua/Wali'} ({terpilih.length})</button>)}</div>
  {galat&&<p className="v2-error" role="alert">{galat}</p>}
  {muat?<p role="status">Memuat dokumen KIP…</p>:<><p className="v2-note">{tampil.length} mahasiswa KIP {jenis} dengan NIM sesuai filter · {terpilih.length} dipilih · TA {tahun}/{tahun+1}. Menunggu verifikasi: {jumlah('menunggu')} · Perlu perbaikan: {jumlah('perbaiki')} · Sesuai: {jumlah('sesuai')}.</p>
   {!tampil.length?<p>Belum ada mahasiswa KIP {jenis} dengan NIM pada tahun ini.</p>:<>
    <p className="v2-note">Status surat: ✓ sesuai · jam menunggu pemeriksaan · tanda peringatan perlu perbaikan · — belum diunggah.</p>
    <table className={styles.tabel}><colgroup>{[5,9,14,14,10,13,9,9,9,8].map((w,i)=><col key={i} style={{width:w+'%'}}/>)}</colgroup><thead><tr>{['Pilih','No. PMB','Nama','NIK','NIM','Program studi','Tidak mundur','Mahasiswa','Orang tua','Tindakan'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
     <tbody>{rows.map(c=><tr key={c.id}><td data-label="Pilih"><input type="checkbox" aria-label={`Pilih ${c.nama} ${c.nomor}`} checked={pilihan.has(c.id)} onChange={e=>pilih(c.id,e.target.checked)}/></td>
      <td data-label="No. PMB">{c.nomor}</td><td data-label="Nama">{c.nama}</td><td data-label="NIK">{c.nik||'—'}</td><td data-label="NIM">{c.nim}</td><td data-label="Program studi">{c.prodi}</td>
      {jenisSurat.map(j=><td key={j} data-label={j==='tidak_mundur'?'Tidak mundur':j==='mahasiswa'?'Mahasiswa':'Orang tua'} className={styles.statusCell}><StatusSurat calon={c} jenis={j}/></td>)}
      <td data-label="Tindakan">{jenisSurat.every(j=>status(c,j)==='sesuai')?<MenuAksi label={'Lihat surat '+c.nama} items={jenisSurat.map(j=>({
       label:'Lihat '+labelSuratKip[j],icon:Eye,onSelect:()=>void lihat(c[`id_${j}`]!),disabled:!c[`id_${j}`]
      }))}/>:<button type="button" aria-expanded={buka===c.id} onClick={()=>setBuka(buka===c.id?null:c.id)}>{buka===c.id?'Tutup':'Verifikasi'}</button>}</td></tr>)}</tbody></table>
    {rows.filter(c=>c.id===buka).map(c=><div className={styles.pemeriksaanSurat} key={c.id}><h3>{c.nama} · {c.nim}</h3><div className={styles.gridSurat}>
     {jenisSurat.map(j=>{const id=c[`id_${j}`],s=status(c,j);return <article key={j}><h4>{labelSuratKip[j]}</h4><p>Status: <strong>{s==='menunggu'?'Menunggu verifikasi':s==='perbaiki'?'Perlu perbaikan':s==='sesuai'?'Sesuai':'Belum diunggah'}</strong></p>
      {c[`catatan_${j}`]&&<p>Catatan: {c[`catatan_${j}`]}</p>}
      {s==='sesuai'&&id?<MenuAksi label={'Lihat '+labelSuratKip[j]} items={[
       {label:'Unduh PDF terisi',icon:Download,onSelect:()=>void unduh([c],j),disabled:sibuk},
       {label:'Lihat surat disetujui',icon:Eye,onSelect:()=>void lihat(id),disabled:sibuk},
      ]}/>:<div className={styles.aksiSurat}><button type="button" disabled={sibuk} onClick={()=>void unduh([c],j)}>Unduh satu</button>{id&&<button type="button" onClick={()=>void lihat(id)}>Lihat unggahan</button>}</div>}
      {id&&s==='menunggu'&&<><textarea aria-label={`Catatan ${labelSuratKip[j]}`} value={catatan[c.id+j]??''} maxLength={1000} placeholder="Catatan perbaikan" onChange={e=>setCatatan(v=>({...v,[c.id+j]:e.target.value}))}/>
       <div className={styles.filter}><button type="button" disabled={sibuk} onClick={()=>void periksa(c,j,'sesuai')}>Tandai sesuai</button>
        <button type="button" disabled={sibuk||(catatan[c.id+j]?.trim().length??0)<3} onClick={()=>void periksa(c,j,'perbaiki')}>Minta perbaikan</button></div></>}</article>})}</div></div>)}
    {pages>1&&<div className={styles.navigasi}><span>Halaman {safe+1} dari {pages}</span><button type="button" disabled={safe===0} onClick={()=>setHalaman(safe-1)}>Sebelumnya</button>
     <button type="button" disabled={safe===pages-1} onClick={()=>setHalaman(safe+1)}>Berikutnya</button></div>}
   </>}</>}
 </section>;
}
