'use client';
import {useEffect,useMemo,useState} from 'react';
import {createPublicDataClient} from '@/lib/public-data';
import {RincianPaket,type Quote} from '../PackageDetails';
import type {Paket} from '../PengaturanPaket';
import {labelRplPublik} from '@/lib/paket-label';
import {labelKelasPmb} from '@/lib/kelas-pmb';
type Props={konfigurasi:{id:string};prodi:{kode:string;nama:string;jenjang:string}[]};
const rp=(n:number)=>`Rp ${new Intl.NumberFormat('id-ID').format(n)}`;
export function LandingPackages({konfigurasi,prodi}:Props){
 const db=useMemo(()=>createPublicDataClient(),[]);
 const [packages,setPackages]=useState<Paket[]>([]),[wave,setWave]=useState<string|null>(null);
 const [code,setCode]=useState(''),[selected,setSelected]=useState(''),[quote,setQuote]=useState<Quote|null>(null),[outcomes,setOutcomes]=useState<Quote[]>([]);
 const [error,setError]=useState(''),[loading,setLoading]=useState(true),[calculating,setCalculating]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{let alive=true;setLoading(true);setError('');setCode('');setSelected('');setQuote(null);setPackages([]);
  void Promise.all([db.from('paket_biaya_pmb').select('*').eq('konfigurasi_id',konfigurasi.id).eq('aktif',true).order('nama'),db.rpc('gelombang_aktif_pmb',{p_konfigurasi:konfigurasi.id})]).then(([p,g])=>{if(!alive)return;if(p.error||g.error)throw Error('Pilihan paket belum dapat dimuat.');setPackages(p.data??[]);setWave(g.data??null)}).catch(()=>{if(alive)setError('Pilihan paket belum dapat dimuat. Silakan coba lagi.')}).finally(()=>{if(alive)setLoading(false)});
  return()=>{alive=false};
 },[db,konfigurasi.id,retry]);
 useEffect(()=>{let alive=true;setQuote(null);setOutcomes([]);setCalculating(false);if(!selected)return;
  setCalculating(true);setError('');const p=packages.find(p=>p.id===selected);
  const requests=[selected,...(p?.hasil==='menunggu'?packages.filter(x=>x.program===p.program&&x.kode_prodi===p.kode_prodi&&(x.gelombang_id===null||x.gelombang_id===wave)&&['lolos','tidak_lolos'].includes(x.hasil)).map(x=>x.id):[])];
  void Promise.all(requests.map(id=>db.rpc('hitung_paket_biaya_pmb',{p_paket:id,p_sks:null}))).then(results=>{if(!alive)return;if(results.some(r=>r.error||!r.data))throw Error('Biaya paket belum tersedia.');setQuote(results[0].data);setOutcomes(results.slice(1).map(r=>r.data))}).catch(()=>{if(alive)setError('Biaya paket belum dapat dihitung. Silakan coba lagi.')}).finally(()=>{if(alive)setCalculating(false)});
  return()=>{alive=false};
 },[db,selected,packages,wave]);
 const available=packages.filter(p=>(p.gelombang_id===null||p.gelombang_id===wave)&&['langsung','menunggu'].includes(p.hasil));
 return <section className="v2-panel paket-publik" id="paket-pmb" aria-labelledby="packages-title"><h2 id="packages-title">RPL, Karyawan, kerja sama, dan KIP</h2><p>Pada S1, Reguler kuliah pagi dan Karyawan kuliah malam dengan surat keterangan kerja wajib. Biaya RPL mengikuti hasil asesmen SKS.</p>
  {loading?<p role="status">Memuat pilihan paket…</p>:error?<p role="alert">{error} <button onClick={()=>setRetry(v=>v+1)}>Coba lagi</button></p>:!wave?<p>Belum ada gelombang aktif untuk paket ini.</p>:!available.length?<p>Belum ada paket yang dibuka pada gelombang ini.</p>:<div className="v2-form"><label>Program studi<select value={code} onChange={e=>{setCode(e.target.value);setSelected('')}}><option value="">Pilih prodi</option>{prodi.filter(p=>available.some(x=>x.kode_prodi===p.kode)).map(p=><option key={p.kode} value={p.kode}>{p.jenjang} {p.nama}</option>)}</select></label><label>Pilihan jalur dan kelas<select value={selected} disabled={!code} onChange={e=>setSelected(e.target.value)}><option value="">Pilih paket</option>{available.filter(p=>p.kode_prodi===code).map(p=><option key={p.id} value={p.id}>{p.jalur==='rpl'?`${labelRplPublik(p.kategori_rpl,p.kelas,prodi.find(item=>item.kode===p.kode_prodi)?.jenjang)} · SPP ${rp(p.biaya_berkala)}/${p.satuan_berkala}`:`${p.nama} · ${labelKelasPmb(p.kelas,prodi.find(item=>item.kode===p.kode_prodi)?.jenjang)}`}</option>)}</select></label></div>}
  {calculating&&<p role="status">Menghitung biaya paket…</p>}
  {quote&&<><RincianPaket harga={quote}/>{outcomes.length>0&&<div><h3>Kemungkinan setelah hasil keluar</h3>{outcomes.map(o=><p key={o.paket_id}><strong>{o.hasil==='lolos'?'Jika lolos':'Jika tidak lolos'}:</strong> {o.kelompok==='kip'&&o.hasil==='lolos'?'Seluruh komponen biaya Rp 0.':`IPI ${rp(o.ipi_awal)} sekali bayar; biaya ${rp(o.biaya_berkala)} per ${o.satuan_berkala}.`}</p>)}</div>}<a className="v2-primary" href="/masuk">Masuk untuk mendaftar</a></>}
 </section>;
}
