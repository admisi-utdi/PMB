'use client';

import {useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {ArrowUpRight,Banknote,ClipboardCheck,Filter,IdCard,RefreshCw,UserCheck,UserMinus} from 'lucide-react';
import {createPmbClient} from '@/lib/supabase';
import {PetaSebaranCalon} from './PetaSebaranCalon';
import {useToast} from './Toast';
import {SkeletonLoader} from './SkeletonLoader';
import styles from './DashboardAdmin.module.css';

const tahapan=[
  ['pemeriksaan','Perlu pemeriksaan',ClipboardCheck],
  ['pembayaran','Menunggu pembayaran',Banknote],
  ['nim','Penerbitan / aktivasi NIM',IdCard],
  ['selesai','NIM aktif',UserCheck],
  ['ditolak','Ditolak / mundur',UserMinus],
] as const;
const tampilan=['Semua bagian','Sebaran dan rekap','Capaian target'] as const;
type Tampilan=typeof tampilan[number];

type Prodi={
  kode_prodi:string; nama:string; jenjang:string; pendaftar:number;
  aktif:number; target:number|null; revisi:string|null;
};
type Ringkasan={
  tahun:number|null; daftar_tahun:number[]; jumlah:number;
  tahap:Record<typeof tahapan[number][0],number>;
  rekap:Record<'rpl'|'non_rpl'|'pagi'|'karyawan'|'tanpa_kelas'|'kip'|'non_kip',number>;
  sebaran:{provinsi:string;jumlah:number}[];
  prodi:Prodi[];
};
type Klien=ReturnType<typeof createPmbClient>;
const angka=(n:number)=>n.toLocaleString('id-ID');
const akademik=(tahun:number)=>tahun+'/'+(tahun+1);
const prodi=(p:Prodi)=>p.jenjang+' '+p.nama;

function Rekap({judul,baris}:{judul:string;baris:[string,number][]}){
  const total=baris.reduce((n,[,v])=>n+v,0);
  return <div className={styles.kelompok} data-pembiayaan={judul==='Pembiayaan'}>
    <h3>{judul}</h3>
    <div className={styles.batang} aria-hidden="true">
      {baris.map(([label,n])=><span key={label} style={{width:total?n/total*100+'%':0}}/>)}
    </div>
    <dl>{baris.map(([label,n])=><div key={label}>
      <dt>{label}</dt>
      <dd>{angka(n)}{total>0&&<span>{angka(Math.round(n/total*1000)/10)}%</span>}</dd>
    </div>)}</dl>
  </div>;
}

function Capaian({aktif,target}:{aktif:number;target:number|null}){
  if(target===null)return <span className={styles.muted}>Belum diatur</span>;
  if(target===0)return <span className={styles.muted}>Tanpa target</span>;
  const rasio=aktif/target*100;
  const persen=aktif<target?Math.min(99.9,Math.round(rasio*10)/10):Math.round(rasio*10)/10;
  return <div className={styles.capaian}>
    <div className={styles.batang} aria-hidden="true">
      <span data-tercapai={aktif>=target} style={{width:Math.min(100,rasio)+'%'}}/>
    </div>
    <strong>{angka(persen)}%</strong>
  </div>;
}

function AturTarget({db,tahun,daftar,tutup}:{db:Klien;tahun:number;daftar:Prodi[];tutup:(simpan:boolean)=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [isi,setIsi]=useState(()=>daftar.map(p=>String(p.target??'')));
  const [galat,setGalat]=useState(''),[sibuk,setSibuk]=useState(false);
  useEffect(()=>{dialog.current?.showModal()},[]);
  const salah=isi.map(v=>v!==''&&(!/^\d+$/.test(v)||Number(v)>2147483647));
  const perubahan=daftar.flatMap((p,i)=>{
    const target=isi[i]===''?null:Number(isi[i]);
    return target===p.target?[]:[{kode_prodi:p.kode_prodi,revisi:p.revisi,target}];
  });
  const terkunci=sibuk||salah.some(Boolean)||perubahan.length===0;
  async function simpan(){
    if(terkunci)return;
    setSibuk(true);setGalat('');
    try{
      const {error}=await db.rpc('simpan_target_pmb',{p_tahun:tahun,p_data:perubahan});
      if(error)throw Error(error.message);
      tutup(true);
    }catch(e){setGalat(e instanceof Error?e.message:'Target belum tersimpan.');setSibuk(false)}
  }
  return <dialog className={'pmb-confirm-dialog '+styles.dialog} ref={dialog} aria-labelledby="judul-target"
    onCancel={e=>{e.preventDefault();if(!sibuk)tutup(false)}}>
    <form onSubmit={e=>{e.preventDefault();void simpan()}}>
      <div className={styles.kepalaDialog}>
        <h2 id="judul-target">Atur target · {akademik(tahun)}</h2>
        <p>Isi target mahasiswa baru per prodi. Kosongkan jika belum ditentukan. Pengaturan ini terpisah dari kuota KIP.</p>
      </div>
      <div className={styles.inputList}>
        {daftar.map((p,i)=><label key={p.kode_prodi} className={styles.isian}>
          <span>{prodi(p)}{salah[i]&&<small role="alert">Isi bilangan bulat mulai dari 0.</small>}</span>
          <input type="text" aria-label={'Target '+prodi(p)} inputMode="numeric" aria-invalid={salah[i]}
            value={isi[i]} placeholder="—" disabled={sibuk}
            onChange={e=>setIsi(isi.map((v,j)=>j===i?e.target.value:v))}/>
        </label>)}
      </div>
      {galat&&<p role="alert" className="v2-error">{galat}</p>}
      <div className="pmb-confirm-actions">
        <button type="button" disabled={sibuk} onClick={()=>tutup(false)}>Batal</button>
        <button type="submit" className="v2-primary" disabled={terkunci}>{sibuk?'Menyimpan…':'Simpan target'}</button>
      </div>
    </form>
  </dialog>;
}

function Target({daftar,atur}:{daftar:Prodi[];atur:()=>void}){
  const diatur=daftar.filter(p=>p.target!==null&&p.target>0);
  const target=diatur.reduce((n,p)=>n+(p.target??0),0);
  const aktif=diatur.reduce((n,p)=>n+p.aktif,0);
  return <section className={'v2-panel '+styles.panel+' '+styles.target} aria-labelledby="target-prodi">
    <div className={styles.baris}>
      <div>
        <h2 id="target-prodi">Capaian target per program studi</h2>
        <p className={styles.muted}>Capaian dihitung dari jumlah mahasiswa dengan NIM aktif.</p>
      </div>
      {daftar.length>0&&<button type="button" className="v2-primary" aria-haspopup="dialog" onClick={atur}>Atur target</button>}
    </div>
    {target>0&&<div className={styles.total}>
      <span><strong>{angka(aktif)} dari {angka(target)}</strong> mahasiswa · {diatur.length} prodi dengan target</span>
      <Capaian aktif={aktif} target={target}/>
    </div>}
    {daftar.length===0?<p>Belum ada program studi.</p>:<div className="v2-scroll">
      <table className={'portal-responsive-table '+styles.tabel} aria-label="Target mahasiswa baru">
        <thead><tr><th scope="col">Program studi</th><th scope="col">Pendaftar</th><th scope="col">NIM aktif</th><th scope="col">Target</th><th scope="col">Capaian</th></tr></thead>
        <tbody>{daftar.map(p=><tr key={p.kode_prodi}>
          <th scope="row" className="portal-table-name">{prodi(p)}</th>
          <td data-label="Pendaftar">{angka(p.pendaftar)}</td>
          <td data-label="NIM aktif">{angka(p.aktif)}</td>
          <td data-label="Target">{p.target===null?'—':angka(p.target)}</td>
          <td className="portal-table-wide" data-label="Capaian"><Capaian aktif={p.aktif} target={p.target}/></td>
        </tr>)}</tbody>
      </table>
    </div>}
  </section>;
}

export function DashboardAdmin(){
  const toast=useToast();
  const db=useMemo(()=>createPmbClient(),[]);
  const [data,setData]=useState<Ringkasan|null>(null);
  const [tahun,setTahun]=useState<number|null>(null);
  const [versi,setVersi]=useState(0),[edit,setEdit]=useState(false);
  const [bukaFilter,setBukaFilter]=useState(false);
  const [bagian,setBagian]=useState<Tampilan>('Semua bagian');
  const [galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
  const [muat,setMuat]=useState(true);
  useEffect(()=>{
    if(edit)return;
    let aktif=true;
    async function baca(){
      setMuat(true);setGalat('');
      try{
        const hasil=await db.rpc('dashboard_admin_pmb',{p_tahun:tahun});
        if(hasil.error)throw Error(hasil.error.message);
        if(aktif)setData(hasil.data);
      }catch(e){
        if(aktif){setData(null);setGalat(e instanceof Error?e.message:'Dashboard belum dapat dimuat.')}
      }finally{if(aktif)setMuat(false)}
    }
    void baca();
    const ulang=()=>setVersi(v=>v+1);
    window.addEventListener('pmb:muat-halaman',ulang);
    return()=>{aktif=false;window.removeEventListener('pmb:muat-halaman',ulang)};
  },[db,edit,tahun,versi]);

  return <main className={'v2-main '+styles.halaman}>
    <header className={styles.kepala}>
      <div>
        <h1>Dashboard PMB</h1>
        {data?.tahun&&<p><strong>{angka(data.jumlah)} pendaftar</strong> · Semua gelombang{bagian!=='Semua bagian'&&' · '+bagian}</p>}
      </div>
      <div className={styles.filter}>
        {data?.tahun&&<label>Tahun akademik
          <select value={tahun??data.tahun} disabled={muat||edit}
            onChange={e=>{setPesan('');setMuat(true);setTahun(Number(e.target.value))}}>
            {data.daftar_tahun.map(t=><option value={t} key={t}>{akademik(t)}</option>)}
          </select>
        </label>}
        {data?.tahun&&<button type="button" disabled={muat||edit}
          aria-label="Filter tampilan" title="Filter tampilan" aria-expanded={bukaFilter}
          aria-controls="filter-dashboard" data-aktif={bagian!=='Semua bagian'}
          onClick={()=>setBukaFilter(!bukaFilter)}>
          <Filter size={17} aria-hidden="true"/>
        </button>}
        <button type="button" aria-label="Muat ulang" title="Muat ulang" disabled={muat||edit}
          onClick={()=>{setPesan('');setVersi(v=>v+1)}}>
          <RefreshCw size={17} aria-hidden="true"/>
        </button>
      </div>
    </header>
    <div id="filter-dashboard" className={styles.pilihan} hidden={!bukaFilter||!data?.tahun} role="group" aria-label="Bagian dashboard">
      {tampilan.map(label=><button key={label} type="button" aria-pressed={bagian===label}
        onClick={()=>setBagian(label)}>{label}</button>)}
    </div>
    {galat&&<p className="v2-error" role="alert">{galat}</p>}
    {pesan&&<p className="v2-success" role="status">{pesan}</p>}
    {muat?<SkeletonLoader label="Memuat Dashboard PMB"/>:data?.tahun?<div className={styles.konten}>
      <div role="navigation" className={styles.kartu} aria-label="Ringkasan proses">
        {tahapan.map(([key,label,Ikon])=><Link key={key} data-tahap={key} href={'/admin/proses?tahap='+key+'&tahun='+data.tahun}>
          <Ikon className={styles.ikon} size={19} aria-hidden="true"/><ArrowUpRight className={styles.panah} size={14} aria-hidden="true"/>
          <strong>{angka(data.tahap[key])}</strong><span>{label}</span>
        </Link>)}
      </div>
      {bagian!=='Capaian target'&&<div className={styles.duaPanel}>
        <section className={'v2-panel '+styles.panel+' '+styles.peta} aria-labelledby="sebaran">
          <div>
            <h2 id="sebaran">Sebaran calon mahasiswa</h2>
            <p className={styles.muted}>Berdasarkan alamat tinggal calon.</p>
          </div>
          <PetaSebaranCalon key={data.tahun} data={data.sebaran}/>
        </section>
        <section className={'v2-panel '+styles.panel+' '+styles.rekap} aria-labelledby="rekap">
          <h2 id="rekap">Rekap pendaftar</h2>
          {data.jumlah===0?<p>Belum ada data untuk direkap.</p>:<>
          <Rekap judul="Jalur masuk" baris={[['Non-RPL',data.rekap.non_rpl],['RPL',data.rekap.rpl]]}/>
          <Rekap judul="Kelas" baris={[['Pagi',data.rekap.pagi],['Karyawan',data.rekap.karyawan],
            ...(data.rekap.tanpa_kelas?[['Tanpa pembagian kelas',data.rekap.tanpa_kelas] as [string,number]]:[])]}/>
          <Rekap judul="Pembiayaan" baris={[['KIP',data.rekap.kip],['Non-KIP',data.rekap.non_kip]]}/>
          </>}
        </section>
      </div>}
      {bagian!=='Sebaran dan rekap'&&<Target daftar={data.prodi} atur={()=>{setPesan('');setEdit(true)}}/>}
      {edit&&<AturTarget db={db} tahun={data.tahun} daftar={data.prodi} tutup={sukses=>{
        if(sukses){
          setPesan('Target tahun akademik '+akademik(data.tahun!)+' tersimpan.');
          toast('sukses','Target per program studi berhasil disimpan.');
        }
        setEdit(false);
      }}/>}
    </div>:data&&<p>Belum ada tahun akademik PMB.</p>}
  </main>;
}
