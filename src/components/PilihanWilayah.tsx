'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';

type Pilihan={kode:string;nama:string};
export type NilaiWilayah={provinsi:string;kabupaten:string;kecamatan:string;desa_kelurahan:string};
type Tingkat=keyof NilaiWilayah;
type Props={nilai:NilaiWilayah;ubah:(tingkat:Tingkat,nama:string)=>void;wajib?:boolean;id:string;batas?:'kabupaten'|'desa_kelurahan';petunjuk?:'tinggal'|'pendidikan'};
const tingkat:Tingkat[]=['provinsi','kabupaten','kecamatan','desa_kelurahan'];
const label:Record<Tingkat,string>={provinsi:'Provinsi',kabupaten:'Kabupaten/kota',kecamatan:'Kecamatan',desa_kelurahan:'Desa/kelurahan'};
const tabel:Record<Tingkat,string>={provinsi:'wilayah_provinsi',kabupaten:'wilayah_kabupaten_kota',kecamatan:'wilayah_kecamatan',desa_kelurahan:'wilayah_desa_kelurahan'};
const induk:Partial<Record<Tingkat,string>>={kabupaten:'provinsi_kode',kecamatan:'kabupaten_kota_kode',desa_kelurahan:'kecamatan_kode'};

function CariWilayah({id,nama,nilai,kode,opsi,nonaktif,memuat,wajib,pilih,petunjuk}:{id:string;nama:string;nilai:string;kode:string;opsi:Pilihan[];nonaktif:boolean;memuat:boolean;wajib:boolean;pilih:(kode:string)=>void;petunjuk?:string}){
 const [buka,setBuka]=useState(false),[cari,setCari]=useState('');
 const wadah=useRef<HTMLDivElement>(null),pencarian=useRef<HTMLInputElement>(null);
 useEffect(()=>{if(!buka)return;const tutup=(e:MouseEvent)=>{if(!wadah.current?.contains(e.target as Node))setBuka(false)};document.addEventListener('mousedown',tutup);pencarian.current?.focus();return()=>document.removeEventListener('mousedown',tutup)},[buka]);
 const hasil=opsi.filter(x=>x.nama.toLocaleLowerCase('id-ID').includes(cari.trim().toLocaleLowerCase('id-ID'))).slice(0,60);
 const terpilih=opsi.find(x=>x.kode===kode)?.nama??nilai;
 return <div className="wilayah-cari" ref={wadah}><span id={`${id}-label`}>{nama} {wajib&&<span className="signup-wajib">*</span>}</span><button type="button" className="wilayah-cari-pemicu" aria-labelledby={`${id}-label`} aria-describedby={petunjuk?`${id}-help`:undefined} aria-haspopup="listbox" aria-expanded={buka} aria-controls={`${id}-opsi`} disabled={nonaktif||memuat} onClick={()=>{setCari('');setBuka(s=>!s)}}><span>{terpilih|| (memuat?'Memuat…':`Pilih ${nama.toLowerCase()}`)}</span><span aria-hidden="true">⌄</span></button>{petunjuk&&<small id={`${id}-help`} style={{display:'block',marginTop:5,fontSize:12,lineHeight:1.6,color:'var(--color-on-surface-muted,#53677a)'}}>{petunjuk}</small>}{buka&&<div className="wilayah-cari-popover"><input ref={pencarian} type="search" value={cari} placeholder={`Cari ${nama.toLowerCase()}…`} aria-label={`Cari ${nama.toLowerCase()}`} onChange={e=>setCari(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setBuka(false);if(e.key==='Enter'){e.preventDefault();if(hasil[0]){pilih(hasil[0].kode);setBuka(false)}}}}/><ul id={`${id}-opsi`} role="listbox">{hasil.map(x=><li key={x.kode} role="option" aria-selected={kode===x.kode}><button type="button" onClick={()=>{pilih(x.kode);setBuka(false)}}>{x.nama}</button></li>)}{!hasil.length&&<li className="wilayah-cari-kosong">Tidak ada wilayah yang cocok.</li>}</ul></div>}</div>;
}

export function PilihanWilayah({nilai,ubah,wajib=false,id,batas='desa_kelurahan',petunjuk}:Props){
 const db=useMemo(()=>createPmbClient(),[]);
 const [kode,setKode]=useState<Record<Tingkat,string>>({provinsi:'',kabupaten:'',kecamatan:'',desa_kelurahan:''});
 const [opsi,setOpsi]=useState<Record<Tingkat,Pilihan[]>>({provinsi:[],kabupaten:[],kecamatan:[],desa_kelurahan:[]});
 const [muat,setMuat]=useState<Partial<Record<Tingkat,boolean>>>({});
 const [galat,setGalat]=useState('');
 const orangTua=kode.provinsi, kabupaten=kode.kabupaten, kecamatan=kode.kecamatan;
 useEffect(()=>{let hidup=true;const muatTingkat=async(t:Tingkat,parent?:string)=>{
   setMuat(s=>({...s,[t]:true}));
   let q=db.from(tabel[t]).select('kode,nama').order('nama').limit(1000);
   if(parent&&induk[t])q=q.eq(induk[t],parent);
   const {data,error}=await q;
   if(!hidup)return;
   setMuat(s=>({...s,[t]:false}));
   if(error){setGalat(`Pilihan ${label[t].toLowerCase()} belum dapat dimuat.`);return}
   setOpsi(s=>({...s,[t]:(data??[]) as Pilihan[]}));
 };
 void muatTingkat('provinsi');
 return()=>{hidup=false};
 },[db]);
 useEffect(()=>{if(!orangTua)return;let hidup=true;setMuat(s=>({...s,kabupaten:true}));void db.from(tabel.kabupaten).select('kode,nama').eq('provinsi_kode',orangTua).order('nama').limit(1000).then(({data,error})=>{if(!hidup)return;setMuat(s=>({...s,kabupaten:false}));if(error)setGalat('Pilihan kabupaten/kota belum dapat dimuat.');else setOpsi(s=>({...s,kabupaten:(data??[]) as Pilihan[]}))});return()=>{hidup=false}},[db,orangTua]);
 useEffect(()=>{if(!kabupaten)return;let hidup=true;setMuat(s=>({...s,kecamatan:true}));void db.from(tabel.kecamatan).select('kode,nama').eq('kabupaten_kota_kode',kabupaten).order('nama').limit(1000).then(({data,error})=>{if(!hidup)return;setMuat(s=>({...s,kecamatan:false}));if(error)setGalat('Pilihan kecamatan belum dapat dimuat.');else setOpsi(s=>({...s,kecamatan:(data??[]) as Pilihan[]}))});return()=>{hidup=false}},[db,kabupaten]);
 useEffect(()=>{if(!kecamatan)return;let hidup=true;setMuat(s=>({...s,desa_kelurahan:true}));void db.from(tabel.desa_kelurahan).select('kode,nama').eq('kecamatan_kode',kecamatan).order('nama').limit(1000).then(({data,error})=>{if(!hidup)return;setMuat(s=>({...s,desa_kelurahan:false}));if(error)setGalat('Pilihan desa/kelurahan belum dapat dimuat.');else setOpsi(s=>({...s,desa_kelurahan:(data??[]) as Pilihan[]}))});return()=>{hidup=false}},[db,kecamatan]);
 // Cocokkan nama yang sudah tersimpan agar data lama tetap terlihat ketika diedit.
 useEffect(()=>{setKode(s=>{for(const t of tingkat){const parent=t==='kabupaten'?s.provinsi:t==='kecamatan'?s.kabupaten:t==='desa_kelurahan'?s.kecamatan:'siap';const ditemukan=opsi[t].find(x=>x.nama===nilai[t]);if(parent&&ditemukan&&!s[t])return {...s,[t]:ditemukan.kode}}return s})},[opsi,nilai.provinsi,nilai.kabupaten,nilai.kecamatan,nilai.desa_kelurahan]);
 function pilih(t:Tingkat,baru:string){
   const nama=opsi[t].find(x=>x.kode===baru)?.nama??'';
   const idx=tingkat.indexOf(t);
   setKode(s=>Object.fromEntries(tingkat.map((k,i)=>[k,i<idx?s[k]:i===idx?baru:''])) as Record<Tingkat,string>);
   setOpsi(s=>Object.fromEntries(tingkat.map((k,i)=>[k,i<=idx?s[k]:[]])) as Record<Tingkat,Pilihan[]>);
   for(let i=idx;i<tingkat.length;i++)ubah(tingkat[i],i===idx?nama:'');
 }
 return <><div className="wilayah-fields">{tingkat.slice(0,batas==='kabupaten'?2:4).map((t,i)=><CariWilayah key={t} id={`${id}-${t}`} nama={label[t]} nilai={nilai[t]} kode={kode[t]} opsi={opsi[t]} nonaktif={i>0&&!kode[tingkat[i-1]]} memuat={!!muat[t]} wajib={wajib} petunjuk={petunjuk?({provinsi:`Pilih provinsi ${petunjuk==='pendidikan'?'sekolah atau kampus asalmu, bukan alamat rumah':'tempat tinggalmu saat ini'}. Ketik nama wilayah untuk mencari.`,kabupaten:'Pilih kabupaten atau kota sesuai provinsi di atas. Pilihan tersedia setelah provinsi dipilih.',kecamatan:'Pilih kecamatan tempat tinggalmu. Pilihan mengikuti kabupaten atau kota yang sudah dipilih.',desa_kelurahan:'Pilih desa atau kelurahan tempat tinggalmu. Pilihan tersedia setelah kecamatan dipilih.'})[t]:undefined} pilih={baru=>pilih(t,baru)}/>)}</div>{galat&&<p className="v2-error" role="alert">{galat}</p>}</>;
}

