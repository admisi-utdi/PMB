'use client';
import {useToast} from './Toast';
import {useOrbitBusy} from '@/components/OrbitDot';
import {useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {labelSkemaBayar} from '@/lib/pilihan-pendaftaran';

type Data={id:string;status:string;cara_bayar_s2:string|null;klaim_biaya_s2:string|null;kategori_biaya_s2:string|null;verifikasi_biaya_s2:boolean|null};
const label:Record<string,string>={umum:'Umum',alumni:'Alumni UTDI',alumni_terbaik:'Alumni UTDI · lulusan terbaik'};
export function VerifikasiBiayaS2({pendaftaran,selesai}:{pendaftaran:Data;selesai:()=>Promise<void>}){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]);
 const [kategori,setKategori]=useState(pendaftaran.verifikasi_biaya_s2?pendaftaran.kategori_biaya_s2??'umum':pendaftaran.klaim_biaya_s2??'umum');
 const [cara,setCara]=useState(pendaftaran.cara_bayar_s2??'bulanan');
 const [alasan,setAlasan]=useState(''),[sibuk,setSibuk]=useOrbitBusy('Menyimpan verifikasi biaya…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 const terkunci=['diterima','ditolak'].includes(pendaftaran.status);
 async function simpan(){setSibuk(true);setGalat('');setPesan('');try{const {error}=await db.rpc('tetapkan_kategori_biaya_s2',{p_pendaftaran:pendaftaran.id,p_kategori:kategori,p_cara_bayar:cara,p_catatan:alasan.trim()});if(error)throw error;await selesai();toast('sukses','Verifikasi biaya S2 tersimpan.');setPesan('Kategori dan tagihan S2 diperbarui.')}catch(e){setGalat(e instanceof Error?e.message:'Keputusan belum tersimpan.')}finally{setSibuk(false)}}
 return <section className="verifikasi-s2"><h3>Keputusan biaya S2</h3><p>Klaim calon: <b>{label[pendaftaran.klaim_biaya_s2??'umum']}</b>. Status: <b>{pendaftaran.verifikasi_biaya_s2?'Sudah diverifikasi':'Perlu verifikasi'}</b>. Status lulusan terbaik termasuk alumni. Penggabungan potongan mengikuti pengaturan Admin.</p>{galat&&<p className="v2-error" role="alert">{galat}</p>}{pesan&&<p className="v2-success" role="status">{pesan}</p>}<div className="v2-form"><label>Kategori yang disahkan<select value={kategori} disabled={terkunci||sibuk} onChange={e=>setKategori(e.target.value)}>{Object.entries(label).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label>Cara bayar<select value={cara} disabled={terkunci||sibuk} onChange={e=>setCara(e.target.value)}>{Object.entries(labelSkemaBayar).map(([nilai,label])=><option key={nilai} value={nilai}>{label}</option>)}</select></label><label className="pendaftaran-awal-lebar">Dasar verifikasi atau alasan koreksi<input value={alasan} disabled={terkunci||sibuk} onChange={e=>setAlasan(e.target.value)} placeholder="Contoh: status alumni diverifikasi pada data akademik"/></label></div>{!terkunci&&<button className="v2-primary" disabled={sibuk||alasan.trim().length<5} onClick={()=>void simpan()}>Simpan keputusan biaya S2</button>}</section>;
}

