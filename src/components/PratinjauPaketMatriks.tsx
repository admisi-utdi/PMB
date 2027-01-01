'use client';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {RincianPaket,type Quote} from './PackageDetails';
import type {Paket} from './PengaturanPaket';

export default function PratinjauPaketMatriks({id}:{id:string}){
 const db=useMemo(()=>createPmbClient(),[]);
 const [paket,setPaket]=useState<Paket[]>([]),[waves,setWaves]=useState<Record<string,string>>({}),[pilih,setPilih]=useState(''),[sks,setSks]=useState(''),[harga,setHarga]=useState<Quote|null>(null),[galat,setGalat]=useState(''),[loading,setLoading]=useState(false);
 useEffect(()=>{
  let live=true;
  void Promise.all([db.from('paket_biaya_pmb').select('*').eq('konfigurasi_id',id).eq('aktif',true).order('nama'),db.from('gelombang_pmb').select('id,nama').eq('konfigurasi_id',id)]).then(([p,g])=>{
   if(!live)return;if(p.error||g.error){setGalat(p.error?.message??g.error?.message??'Gagal membaca biaya');return}
   setPaket(p.data??[]);setWaves(Object.fromEntries((g.data??[]).map(w=>[w.id,w.nama])));
  });return()=>{live=false};
 },[id,db]);
 const selected=paket.find(p=>p.id===pilih);
 useEffect(()=>{
  let live=true;setHarga(null);setGalat('');if(!pilih){setLoading(false);return}
  const n=sks===''?null:Number(sks);if(n!==null&&(!Number.isInteger(n)||n<0)){setGalat('SKS asesmen harus bilangan bulat nol atau lebih.');return}
  setLoading(true);
  void db.rpc('hitung_paket_biaya_pmb',{p_paket:pilih,p_sks:selected?.jalur==='rpl'?n:null}).then(r=>{
   if(!live)return;setLoading(false);if(r.error){setGalat(r.error.message);return}setHarga(r.data);if(!r.data)setGalat('Biaya belum dapat dihitung. Periksa status paket.');
  });return()=>{live=false};
 },[db,pilih,sks,selected?.jalur]);
 return <section className="paket-editor" aria-label="Pratinjau paket dari Matriks">
  <h3>Paket dari Matriks</h3><p>Memakai biaya tersimpan yang ditandai siap digunakan. Pratinjau tidak membuat tagihan.</p>
  <div className="v2-form"><label>Paket pratinjau<select aria-label="Paket pratinjau" value={pilih} onChange={e=>{setPilih(e.target.value);setSks('')}}><option value="">Pilih kombinasi biaya</option>{paket.map(p=><option key={p.id} value={p.id}>{p.nama} · {p.gelombang_id?waves[p.gelombang_id]??'Gelombang':'Semua gelombang'}</option>)}</select></label>
  {selected?.jalur==='rpl'&&<label>SKS hasil asesmen (simulasi)<input type="number" min="0" value={sks} onChange={e=>setSks(e.target.value)}/><small>Kosongkan untuk melihat kondisi menunggu asesmen.</small></label>}</div>
  {loading&&<p role="status">Menghitung biaya paket…</p>}{galat&&<p className="v2-error" role="alert">{galat}</p>}
  {harga&&<RincianPaket harga={harga}/>}
 </section>;
}

