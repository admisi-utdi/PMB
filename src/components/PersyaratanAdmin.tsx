'use client';
import {useOrbitBusy} from '@/components/OrbitDot';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import styles from './PersyaratanAdmin.module.css';
import {KELAS_PMB,labelKelasPmb} from '@/lib/kelas-pmb';

type Aturan={id?:string;konfigurasi_id:string;tahap:2|3;jenis:string;nama:string;keterangan:string;jenjang:string|null;jalur:string|null;kelompok:string|null;kelas:string|null;dasar_seleksi:string|null;kode_prodi:string|null;paket_id:string|null;klaim_s2:string|null;format_berkas:string[];wajib:boolean;aktif:boolean;urutan:number};
const kosong=(id:string,tahap:2|3):Aturan=>({konfigurasi_id:id,tahap,jenis:'',nama:'',keterangan:'',jenjang:null,jalur:null,kelompok:null,kelas:null,dasar_seleksi:null,kode_prodi:null,paket_id:null,klaim_s2:null,format_berkas:['application/pdf','image/jpeg','image/png'],wajib:true,aktif:true,urutan:100});
const labelKelompok:Record<string,string>={reguler:'Reguler',mandiri:'Mandiri',karyawan:'Karyawan',rpl:'RPL',kip:'KIP Kuliah',kerjasama:'Beasiswa Subsidi'};
const filterAwal={cari:'',jenjang:'',jalur:'',kelompok:'',kelas:'',kode_prodi:'',wajib:'',aktif:''};
const pilihan=(value:string|null)=>value??'';
export function PersyaratanAdmin({konfigurasiId,draft,prodi}:{konfigurasiId:string;draft:boolean;prodi:{kode:string;nama:string;jenjang:string}[]}){
 const db=useMemo(()=>createPmbClient(),[]),[aturan,setAturan]=useState<Aturan[]>([]),[paket,setPaket]=useState<{id:string;nama:string}[]>([]);
 const [filter,setFilter]=useState(filterAwal);
 const [tahap,setTahap]=useState<2|3>(2);
 const [edit,setEdit]=useState<Aturan|null>(null),[sibuk,setSibuk]=useOrbitBusy('Menyimpan persyaratan…'),[pesan,setPesan]=useState(''),[galat,setGalat]=useState('');
 async function muat(){const [a,p]=await Promise.all([db.from('persyaratan_pmb').select('*').eq('konfigurasi_id',konfigurasiId).order('urutan').order('nama'),db.from('paket_biaya_pmb').select('id,nama').eq('konfigurasi_id',konfigurasiId).order('nama')]);if(a.error||p.error)throw Error(a.error?.message??p.error?.message);setAturan((a.data??[]) as Aturan[]);setPaket(p.data??[])}
 useEffect(()=>{void muat().catch(e=>setGalat(e.message))},[konfigurasiId,db]);
 function ubah(patch:Partial<Aturan>){setEdit(before=>before?{...before,...patch}:before)}
 async function simpan(){if(!edit)return;setGalat('');setPesan('');if(!/^[a-z][a-z0-9_]{1,49}$/.test(edit.jenis)||edit.nama.trim().length<3){setGalat('Isi kode jenis berkas (huruf kecil dan garis bawah) serta nama persyaratan.');return}if(edit.klaim_s2&&edit.jenjang!=='S2'){setGalat('Syarat status alumni S2 harus dibatasi pada jenjang S2.');return}if(edit.kelas&&edit.jenjang!=='S1'){setGalat('Batas kelas pagi/malam hanya berlaku untuk S1.');return}setSibuk(true);try{const {error}=await db.from('persyaratan_pmb').upsert({...edit,nama:edit.nama.trim(),keterangan:edit.keterangan.trim()});if(error)throw Error(error.message);await muat();setEdit(null);setPesan('Persyaratan tersimpan pada rancangan. Terbitkan versi untuk memberlakukannya.')}catch(e){setGalat(e instanceof Error?e.message:String(e))}finally{setSibuk(false)}}
 const aturanTahap=aturan.filter(r=>(r.tahap??2)===tahap);
 const daftar=aturanTahap.filter(r=>{
  const query=filter.cari.trim().toLocaleLowerCase('id');
  if(query&&![r.nama,r.jenis,r.keterangan,paket.find(p=>p.id===r.paket_id)?.nama??''].some(v=>v.toLocaleLowerCase('id').includes(query)))return false;
  for(const key of ['jenjang','jalur','kelompok','kelas','kode_prodi'] as const){
   if(filter[key]&&(filter[key]==='umum'?!!r[key]:r[key]!==filter[key]))return false;
  }
  return (!filter.wajib||r.wajib===(filter.wajib==='ya'))&&(!filter.aktif||r.aktif===(filter.aktif==='ya'));
 });
 const jumlahFilter=Object.values(filter).filter(v=>v.trim()).length;
 const filterPilihan=[
  {key:'jenjang',label:'Jenjang',opsi:[['S1','S1'],['S2','S2']]},
  {key:'jalur',label:'Jalur masuk',opsi:[['non_rpl','Non-RPL'],['rpl','RPL']]},
  {key:'kelompok',label:'Kelompok paket',opsi:Object.entries(labelKelompok)},
  {key:'kode_prodi',label:'Program studi',opsi:prodi.map(p=>[p.kode,p.jenjang+' '+p.nama])},
  {key:'kelas',label:'Kelas',opsi:[['reguler',KELAS_PMB.reguler],['karyawan',KELAS_PMB.karyawan]]},
  {key:'wajib',label:'Kewajiban',opsi:[['ya','Wajib'],['tidak','Opsional']]},
  {key:'aktif',label:'Status',opsi:[['ya','Aktif'],['tidak','Nonaktif']]}
 ] as const;
 return <div className="persyaratan-admin"><h2>Persyaratan berkas</h2><p>Atur berkas menurut jenjang, kelas S1 (pagi/malam), jalur, kelompok paket, dasar seleksi, prodi, atau satu paket tertentu. Bidang kosong berarti berlaku umum. Surat keterangan kerja wajib untuk kelas Karyawan, baik RPL maupun Non-RPL.</p>{galat&&<p className="v2-error" role="alert">{galat}</p>}{pesan&&<p className="v2-success" role="status">{pesan}</p>}
 <div className="v2-toolbar" role="group" aria-label="Tahap persyaratan">
  <button type="button" className={tahap===2?'v2-primary':undefined} aria-pressed={tahap===2} onClick={()=>{setTahap(2);setEdit(null);setFilter(filterAwal)}}>Tahap 2 · Pendaftaran</button>
  <button type="button" className={tahap===3?'v2-primary':undefined} aria-pressed={tahap===3} onClick={()=>{setTahap(3);setEdit(null);setFilter(filterAwal)}}>Tahap 3 · Registrasi</button>
 </div>
 {tahap===3&&<p>Calon mengunggah berkas wajib sebelum aktivasi NIM. Nonaktifkan persyaratan untuk mengeluarkannya dari rancangan. Perubahan berlaku bagi pendaftaran pada versi yang diterbitkan.</p>}
 <div className={styles.filters} role="group" aria-label="Filter persyaratan berkas">
  <label>Cari berkas<input type="search" value={filter.cari} placeholder="Nama atau kode berkas" onChange={e=>setFilter(v=>({...v,cari:e.target.value}))}/></label>
  {filterPilihan.map(f=><label key={f.key}>{f.label}<select value={filter[f.key]} onChange={e=>setFilter(v=>({...v,[f.key]:e.target.value}))}>
   <option value="">Semua</option>{!['wajib','aktif'].includes(f.key)&&<option value="umum">Umum (tanpa batasan)</option>}{f.opsi.map(([v,n])=><option key={v} value={v}>{n}</option>)}
  </select></label>)}
 </div>
 <div className={styles.summary}><p role="status">{daftar.length} dari {aturanTahap.length} persyaratan</p>{jumlahFilter>0&&<button type="button" onClick={()=>setFilter(filterAwal)}>Reset filter ({jumlahFilter})</button>}</div>
 <p className="v2-note">Filter mengikuti pengelompokan aturan. Pilih Umum untuk aturan tanpa batasan pada kategori tersebut.</p>
 {!daftar.length&&<p>Tidak ada persyaratan yang sesuai filter.</p>}
 <div className="v2-scroll"><table className="portal-responsive-table"><thead><tr><th>Persyaratan</th><th>Berlaku untuk</th><th>Wajib</th><th>Status</th><th>Tindakan</th></tr></thead><tbody>{daftar.map(r=><tr key={r.id}><th scope="row" className="portal-table-name">{r.nama}<small>{r.jenis}</small></th><td data-label="Berlaku untuk" className="portal-table-wide">{[r.jenjang,r.klaim_s2==='alumni'?'Alumni UTDI':r.klaim_s2==='alumni_terbaik'?'Alumni UTDI · lulusan terbaik':null,r.jalur==='non_rpl'?'Non-RPL':r.jalur==='rpl'?'RPL':null,r.kelompok?(labelKelompok[r.kelompok]??r.kelompok):null,r.kelas?labelKelasPmb(r.kelas,'S1'):null,r.dasar_seleksi,r.kode_prodi,r.paket_id?paket.find(p=>p.id===r.paket_id)?.nama:null].filter(Boolean).join(' · ')||'Semua pilihan'}</td><td data-label="Kewajiban">{r.wajib?'Wajib':'Opsional'}</td><td data-label="Status">{r.aktif?'Aktif':'Nonaktif'}</td><td className="portal-table-action"><button disabled={!draft||sibuk} onClick={()=>setEdit({...r})}>Edit</button></td></tr>)}</tbody></table></div>
 {draft&&<button onClick={()=>setEdit(kosong(konfigurasiId,tahap))}>+ Persyaratan baru</button>}
 {edit&&draft&&<div className="persyaratan-editor"><h3>{edit.id?'Edit persyaratan':'Persyaratan baru'}</h3><div className="v2-form"><label>Kode jenis berkas<input value={edit.jenis} disabled={!!edit.id} onChange={e=>ubah({jenis:e.target.value.toLowerCase().replace(/[^a-z0-9_]/g,'_')})} placeholder="contoh: surat_mitra"/></label><label>Nama yang dilihat calon<input value={edit.nama} onChange={e=>ubah({nama:e.target.value})}/></label><label className="persyaratan-lebar">Petunjuk singkat<input value={edit.keterangan} onChange={e=>ubah({keterangan:e.target.value})}/></label>
 <label>Jenjang<select value={pilihan(edit.jenjang)} onChange={e=>ubah({jenjang:e.target.value||null,klaim_s2:e.target.value==='S2'?edit.klaim_s2:null,kelas:e.target.value==='S1'?edit.kelas:null})}><option value="">Semua</option><option>S1</option><option>S2</option></select></label><label>Status alumni S2<select value={pilihan(edit.klaim_s2)} disabled={edit.jenjang!=='S2'} onChange={e=>ubah({klaim_s2:e.target.value||null})}><option value="">Semua status S2</option><option value="alumni">Alumni UTDI</option><option value="alumni_terbaik">Alumni UTDI · lulusan terbaik</option></select></label><label>Jalur masuk<select value={pilihan(edit.jalur)} onChange={e=>ubah({jalur:e.target.value||null})}><option value="">Semua</option><option value="non_rpl">Non-RPL</option><option value="rpl">RPL</option></select></label>
 <label>Kelas S1<select value={pilihan(edit.kelas)} disabled={edit.jenjang!=='S1'} onChange={e=>ubah({kelas:e.target.value||null})}><option value="">Kedua kelas</option><option value="reguler">{KELAS_PMB.reguler}</option><option value="karyawan">{KELAS_PMB.karyawan}</option></select></label><label>Kelompok paket<select value={pilihan(edit.kelompok)} onChange={e=>ubah({kelompok:e.target.value||null})}><option value="">Semua</option>{['reguler','karyawan','rpl','kip','kerjasama'].map(v=><option key={v} value={v}>{v}</option>)}</select></label><label>Dasar seleksi<select value={pilihan(edit.dasar_seleksi)} onChange={e=>ubah({dasar_seleksi:e.target.value||null})}><option value="">Semua</option>{[['rapor','Rapor'],['utbk','UTBK'],['tka','TKA'],['prestasi','Prestasi'],['tes','Tes/seleksi']].map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
 <label>Program studi<select value={pilihan(edit.kode_prodi)} onChange={e=>ubah({kode_prodi:e.target.value||null})}><option value="">Semua</option>{prodi.map(p=><option key={p.kode} value={p.kode}>{p.jenjang} {p.nama}</option>)}</select></label><label>Paket spesifik<select value={pilihan(edit.paket_id)} onChange={e=>ubah({paket_id:e.target.value||null})}><option value="">Semua paket sesuai bidang lain</option>{paket.map(p=><option key={p.id} value={p.id}>{p.nama}</option>)}</select></label>
 <label>Format berkas<select value={edit.format_berkas.length===1&&edit.format_berkas[0]==='application/pdf'?'pdf':edit.format_berkas.includes('application/pdf')?'umum':'gambar'} onChange={e=>ubah({format_berkas:e.target.value==='pdf'?['application/pdf']:e.target.value==='gambar'?['image/jpeg','image/png']:['application/pdf','image/jpeg','image/png']})}><option value="umum">PDF, JPG, PNG</option><option value="pdf">PDF saja</option><option value="gambar">JPG atau PNG</option></select></label><label>Urutan<input type="number" min="1" max="999" value={edit.urutan} onChange={e=>ubah({urutan:Number(e.target.value)})}/></label>
 <label className="v2-check"><input type="checkbox" checked={edit.wajib} onChange={e=>ubah({wajib:e.target.checked})}/>{tahap===3?'Wajib untuk aktivasi NIM':'Wajib diunggah saat daftar'}</label><label className="v2-check"><input type="checkbox" checked={edit.aktif} onChange={e=>ubah({aktif:e.target.checked})}/>Aktif untuk pilihan baru</label></div><div className="v2-toolbar"><button disabled={sibuk} onClick={()=>setEdit(null)}>Batal</button><button className="v2-primary" disabled={sibuk} onClick={()=>void simpan()}>{sibuk?'Menyimpan…':'Simpan persyaratan'}</button></div></div>}
 </div>;
}

