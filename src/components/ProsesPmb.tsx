'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {createPmbClient} from '@/lib/supabase';
import {SkeletonLoader} from './SkeletonLoader';

type Calon={id:string;nomor:string;nama:string;kode_prodi:string;status:string;dikirim_pada:string|null;mundur_pada:string|null};
type Tagihan={pendaftaran_id:string;jenis:string;status:string;pembayar:string;nominal:number};
type Nim={pendaftaran_id:string;id_drive:string|null;diaktivasi_pada:string|null;status_nim:string};
type Prodi={kode:string;nama:string};
type Tahap='semua'|'pemeriksaan'|'pembayaran'|'nim'|'selesai'|'ditolak';

export function ProsesPmb({area}:{area:'admin'|'operator'}){
 const db=useMemo(()=>createPmbClient(),[]);
 const [calon,setCalon]=useState<Calon[]>([]),[tagihan,setTagihan]=useState<Tagihan[]>([]),[nim,setNim]=useState<Nim[]>([]),[prodi,setProdi]=useState<Prodi[]>([]);
 const [cari,setCari]=useState(''),[filter,setFilter]=useState<Tahap>('semua'),[muat,setMuat]=useState(true),[galat,setGalat]=useState('');
 useEffect(()=>{let aktif=true;void (async()=>{const [p,t,n,pr]=await Promise.all([
  db.from('pendaftaran').select('id,nomor,nama,kode_prodi,status,dikirim_pada,mundur_pada').order('dikirim_pada',{ascending:false}).limit(500),
  db.from('tagihan').select('pendaftaran_id,jenis,status,pembayar,nominal').limit(1500),
  db.from('penerbitan_nim_pmb').select('pendaftaran_id,id_drive,diaktivasi_pada,status_nim').limit(500),
  db.from('program_studi').select('kode,nama')
 ]);if(!aktif)return;if(p.error||t.error||n.error||pr.error)setGalat(p.error?.message??t.error?.message??n.error?.message??pr.error?.message??'Data proses belum dapat dimuat.');else{setCalon((p.data??[]) as Calon[]);setTagihan((t.data??[]) as Tagihan[]);setNim((n.data??[]) as Nim[]);setProdi((pr.data??[]) as Prodi[])}setMuat(false)})();return()=>{aktif=false}},[db]);
 const tagihanDaftar=new Map(tagihan.filter(t=>t.jenis==='pendaftaran').map(t=>[t.pendaftaran_id,t]));
 const tagihanAwal=new Map(tagihan.filter(t=>t.jenis==='kuliah_pertama'&&t.pembayar==='calon'&&t.nominal>0).map(t=>[t.pendaftaran_id,t]));
 const nimCalon=new Map(nim.map(n=>[n.pendaftaran_id,n]));
 function tahap(p:Calon):Tahap{const n=nimCalon.get(p.id);if(p.mundur_pada||n?.status_nim==='dilepas')return 'ditolak';if(n?.diaktivasi_pada)return 'selesai';if(n)return 'nim';if(p.status==='ditolak')return 'ditolak';if(p.status==='diterima'){const t=tagihanAwal.get(p.id);return !t||t.status==='lunas'?'nim':'pembayaran'}return 'pemeriksaan'}
 const namaProdi=new Map(prodi.map(p=>[p.kode,p.nama]));
 const terlihat=calon.filter(p=>{const teks=`${p.nomor} ${p.nama} ${p.kode_prodi} ${namaProdi.get(p.kode_prodi)??''}`.toLocaleLowerCase('id-ID');return (filter==='semua'||tahap(p)===filter)&&teks.includes(cari.toLocaleLowerCase('id-ID'))});
 const hitung=(jenis:Tahap)=>calon.filter(p=>tahap(p)===jenis).length;
 const label:Tahap[]=['pemeriksaan','pembayaran','nim','selesai','ditolak'];
 const keterangan:Record<Tahap,string>={semua:'Semua',pemeriksaan:'Perlu pemeriksaan',pembayaran:'Menunggu pembayaran',nim:'Penerbitan / aktivasi NIM',selesai:'NIM aktif',ditolak:'Ditolak / mundur'};
 const statusBayar=(tagihan?:Tagihan)=>tagihan?tagihan.status==='lunas'?'Lunas':'Belum dibayar':'Belum ditagihkan';
 const statusPenerimaan=(p:Calon)=>p.mundur_pada?'Mengundurkan diri':p.status==='diterima'?'Diterima':p.status==='ditolak'?'Ditolak':p.status==='diperiksa'?'Sedang diperiksa':'Menunggu pemeriksaan';
 return <main className="v2-main proses-pmb"><h1>Proses PMB</h1><p>Pantau seluruh pendaftaran dan buka tindakan berikutnya dari satu tempat. Keputusan penerimaan, tagihan, serta NIM tetap tercatat pada data calon yang sama.</p>
 {galat&&<p className="v2-error" role="alert">{galat}</p>}{muat?<SkeletonLoader label="Memuat proses pendaftaran"/>:<><div className="proses-pmb-ringkas" aria-label="Ringkasan proses">{label.map(x=><button key={x} type="button" className={filter===x?'aktif':''} onClick={()=>setFilter(filter===x?'semua':x)}><strong>{hitung(x)}</strong><span>{keterangan[x]}</span></button>)}</div>
 <section className="v2-panel"><div className="proses-pmb-filter"><label>Cari pendaftar<input value={cari} onChange={e=>setCari(e.target.value)} placeholder="Nomor, nama, atau prodi"/></label><label>Tahap<select value={filter} onChange={e=>setFilter(e.target.value as Tahap)}>{(['semua',...label] as Tahap[]).map(x=><option key={x} value={x}>{keterangan[x]}</option>)}</select></label></div><div className="v2-scroll"><table><thead><tr><th>Nomor</th><th>Nama pendaftar</th><th>Program studi</th><th>Status penerimaan</th><th>Biaya pendaftaran</th><th>Biaya registrasi</th><th>NIM</th><th>Tindakan</th></tr></thead><tbody>{terlihat.map(p=>{const daftar=tagihanDaftar.get(p.id),registrasi=tagihanAwal.get(p.id),n=nimCalon.get(p.id),fase=tahap(p);const rincian=`/${area}/pendaftaran?cari=${encodeURIComponent(p.nomor)}&detail=${encodeURIComponent(p.id)}`;return <tr key={p.id} className="proses-pmb-row" tabIndex={0} role="link" aria-label={`Buka detail ${p.nama}`} onClick={()=>window.location.assign(rincian)} onKeyDown={e=>{if(e.key==='Enter')window.location.assign(rincian)}}><th>{p.nomor}</th><td>{p.nama}</td><td>{namaProdi.get(p.kode_prodi)??p.kode_prodi}</td><td>{statusPenerimaan(p)}</td><td>{statusBayar(daftar)}</td><td>{p.status==='diterima'?statusBayar(registrasi):'Belum ditagihkan'}</td><td>{n?.status_nim==='dilepas'?'Dilepas':n?.diaktivasi_pada?'Aktif':n?.id_drive?'Menunggu aktivasi':n?'PDF tertunda':'Belum terbit'}</td><td><Link className="proses-pmb-detail-link" href={rincian}>{fase==='pemeriksaan'?'Periksa & putuskan':'Buka detail'}</Link></td></tr>})}</tbody></table></div>{!terlihat.length&&<p>Tidak ada pendaftar pada pilihan ini.</p>}<small>Ringkasan mencakup hingga 500 pendaftaran terbaru.</small></section></>}</main>;
}
