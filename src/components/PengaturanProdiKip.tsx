'use client';

import {useEffect,useMemo,useState} from 'react';
import type {createPmbClient} from '@/lib/supabase';
import {useOrbitBusy} from './OrbitDot';
import {useToast} from './Toast';
import styles from './PengaturanProdiKip.module.css';

type Klien=ReturnType<typeof createPmbClient>;
type ProdiKip={kode_prodi:string;kode_prodi_resmi:string|null;nama:string;kategori:'A'|'B'|'C'|'';usulan_ukt_spp:number|null;revisi:string|null};

export function PengaturanProdiKip({db,tahun}:{db:Klien;tahun:number}){
 const toast=useToast();
 const [daftar,setDaftar]=useState<ProdiKip[]>([]),[tersimpan,setTersimpan]=useState<ProdiKip[]>([]);
 const [memuat,setMemuat]=useState(true),[sibuk,setSibuk]=useOrbitBusy('Menyimpan data prodi KIP…');
 const [galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 const perubahan=useMemo(()=>daftar.filter((item,i)=>item.kategori!==tersimpan[i]?.kategori||item.usulan_ukt_spp!==tersimpan[i]?.usulan_ukt_spp),[daftar,tersimpan]);
 const tidakValid=perubahan.some(item=>!item.kategori||item.usulan_ukt_spp!==null&&(!Number.isInteger(item.usulan_ukt_spp)||item.usulan_ukt_spp<0||item.usulan_ukt_spp>1_000_000_000));

 async function baca(){
  const [prodi,akreditasi]=await Promise.all([
   db.from('program_studi').select('kode,kode_prodi_resmi,nama').eq('jenjang','S1').order('nama'),
   db.from('akreditasi_prodi_kip_pmb').select('kode_prodi,kategori,usulan_ukt_spp,revisi').eq('tahun',tahun),
  ]);
  if(prodi.error||akreditasi.error)throw Error(prodi.error?.message||akreditasi.error?.message);
  const peta=new Map((akreditasi.data??[]).map(item=>[item.kode_prodi,item]));
  const rows:ProdiKip[]=(prodi.data??[]).map(item=>({kode_prodi:item.kode,kode_prodi_resmi:item.kode_prodi_resmi,nama:item.nama,
   kategori:(peta.get(item.kode)?.kategori??'') as ProdiKip['kategori'],
   usulan_ukt_spp:peta.get(item.kode)?.usulan_ukt_spp??null,revisi:peta.get(item.kode)?.revisi??null}));
  setDaftar(rows);setTersimpan(rows);
 }
 useEffect(()=>{let hidup=true;setMemuat(true);setGalat('');
  void Promise.all([
   db.from('program_studi').select('kode,kode_prodi_resmi,nama').eq('jenjang','S1').order('nama'),
   db.from('akreditasi_prodi_kip_pmb').select('kode_prodi,kategori,usulan_ukt_spp,revisi').eq('tahun',tahun),
  ]).then(([prodi,akreditasi])=>{
   if(!hidup)return;
   if(prodi.error||akreditasi.error)throw Error(prodi.error?.message||akreditasi.error?.message);
   const peta=new Map((akreditasi.data??[]).map(item=>[item.kode_prodi,item]));
   const rows:ProdiKip[]=(prodi.data??[]).map(item=>({kode_prodi:item.kode,kode_prodi_resmi:item.kode_prodi_resmi,nama:item.nama,
    kategori:(peta.get(item.kode)?.kategori??'') as ProdiKip['kategori'],
    usulan_ukt_spp:peta.get(item.kode)?.usulan_ukt_spp??null,revisi:peta.get(item.kode)?.revisi??null}));
   setDaftar(rows);setTersimpan(rows);
  }).catch(error=>{if(hidup)setGalat(error instanceof Error?error.message:'Data prodi KIP belum dapat dimuat.')})
   .finally(()=>{if(hidup)setMemuat(false)});
  return()=>{hidup=false};
 },[db,tahun]);

 async function simpan(){
  if(sibuk||!perubahan.length||tidakValid)return;
  setSibuk(true);setGalat('');setPesan('');
  try{
   const {error}=await db.rpc('simpan_akreditasi_prodi_kip_pmb',{p_tahun:tahun,
    p_data:perubahan.map(({kode_prodi,kategori,usulan_ukt_spp,revisi})=>({kode_prodi,kategori,usulan_ukt_spp,revisi}))});
   if(error)throw Error(error.message);
   await baca();setPesan(`Data prodi KIP TA ${tahun}/${tahun+1} tersimpan.`);
   toast('sukses','Akreditasi dan usulan UKT/SPP tersimpan.');
  }catch(error){setGalat(error instanceof Error?error.message:'Data prodi KIP belum tersimpan.');}
  finally{setSibuk(false)}
 }
 return <section className={styles.panel} aria-labelledby="judul-prodi-kip">
  <h2 id="judul-prodi-kip">Data program studi KIP</h2>
  <p>Kode resmi prodi mengikuti data induk PMB dan dapat menjadi rujukan RPL. Kode internal dipakai untuk relasi PMB. Akreditasi dan usulan UKT/SPP berlaku untuk TA {tahun}/{tahun+1}.</p>
  {galat&&<p className="v2-error" role="alert">{galat}</p>}{pesan&&<p className="v2-success" role="status">{pesan}</p>}
  {memuat?<p role="status">Memuat data prodi…</p>:<div className={styles.tableWrap}><table className={styles.table}>
   <thead><tr><th scope="col">Kode prodi resmi</th><th scope="col">Kode internal</th><th scope="col">Nama prodi</th><th scope="col">Akreditasi</th><th scope="col">Usulan UKT/SPP (Rp)</th></tr></thead>
   <tbody>{daftar.map((item,i)=><tr key={item.kode_prodi}>
    <th scope="row" data-label="Kode prodi resmi">{item.kode_prodi_resmi??'—'}</th><td data-label="Kode internal">{item.kode_prodi}</td><td data-label="Nama prodi">{item.nama}</td>
    <td data-label="Akreditasi"><select aria-label={`Akreditasi ${item.nama}`} value={item.kategori} disabled={sibuk}
     onChange={event=>setDaftar(rows=>rows.map((row,n)=>n===i?{...row,kategori:event.target.value as ProdiKip['kategori']}:row))}>
     <option value="" disabled={!!item.revisi}>Belum diatur</option><option value="A">A / Unggul / Internasional</option>
     <option value="B">B / Baik Sekali</option><option value="C">C / Baik</option></select></td>
    <td data-label="Usulan UKT/SPP"><input aria-label={`Usulan UKT/SPP ${item.nama}`} type="number" inputMode="numeric" min="0" max="1000000000" step="1"
     value={item.usulan_ukt_spp??''} disabled={sibuk} onChange={event=>{const raw=event.target.value;setDaftar(rows=>rows.map((row,n)=>n===i?{...row,usulan_ukt_spp:raw===''?null:Number(raw)}:row))}}/></td>
   </tr>)}</tbody>
  </table></div>}
  <div className={styles.actions}><button type="button" disabled={sibuk||!perubahan.length} onClick={()=>setDaftar(tersimpan)}>Batalkan perubahan</button>
   <button type="button" className="v2-primary" disabled={sibuk||!perubahan.length||tidakValid} onClick={()=>void simpan()}>{sibuk?'Menyimpan…':'Simpan data prodi KIP'}</button></div>
 </section>;
}

