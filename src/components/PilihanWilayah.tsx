'use client';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';

type Pilihan={kode:string;nama:string};
export type NilaiWilayah={provinsi:string;kabupaten:string;kecamatan:string;desa_kelurahan:string};
type Tingkat=keyof NilaiWilayah;
type Props={nilai:NilaiWilayah;ubah:(tingkat:Tingkat,nama:string)=>void;wajib?:boolean;id:string};
const tingkat:Tingkat[]=['provinsi','kabupaten','kecamatan','desa_kelurahan'];
const label:Record<Tingkat,string>={provinsi:'Provinsi',kabupaten:'Kabupaten/kota',kecamatan:'Kecamatan',desa_kelurahan:'Desa/kelurahan'};
const tabel:Record<Tingkat,string>={provinsi:'wilayah_provinsi',kabupaten:'wilayah_kabupaten_kota',kecamatan:'wilayah_kecamatan',desa_kelurahan:'wilayah_desa_kelurahan'};
const induk:Partial<Record<Tingkat,string>>={kabupaten:'provinsi_kode',kecamatan:'kabupaten_kota_kode',desa_kelurahan:'kecamatan_kode'};

export function PilihanWilayah({nilai,ubah,wajib=false,id}:Props){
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
 return <><div className="wilayah-fields">{tingkat.map((t,i)=><label key={t} htmlFor={`${id}-${t}`}>{label[t]} {wajib&&<span className="signup-wajib">*</span>}<select id={`${id}-${t}`} required={wajib} value={kode[t]} disabled={i>0&&!kode[tingkat[i-1]]||!!muat[t]} onChange={e=>pilih(t,e.target.value)}><option value="">{muat[t]?'Memuat…':`Pilih ${label[t].toLowerCase()}`}</option>{opsi[t].map(x=><option value={x.kode} key={x.kode}>{x.nama}</option>)}</select></label>)}</div>{galat&&<p className="v2-error" role="alert">{galat}</p>}</>;
}
