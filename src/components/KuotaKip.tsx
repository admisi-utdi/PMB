'use client';

import {type CSSProperties,useEffect,useRef,useState} from 'react';
import type {createPmbClient} from '@/lib/supabase';
import {pemicuDetailCalon,type BukaDetailCalon} from './ModalDetailCalon';
import styles from './KuotaKip.module.css';

const jenisKip={reguler:'Reguler',aspirasi:'Aspirasi'};
const kelompok={pendaftar:'Pendaftar',dicalonkan:'Dicalonkan',ditetapkan:'Ditetapkan'};
const status={...kelompok,mundur:'Mundur',tidak_lolos:'Tidak lolos'};
type Jenis=keyof typeof jenisKip;
type Kelompok=keyof typeof kelompok;
type Klien=ReturnType<typeof createPmbClient>;
type Baris=Record<Kelompok,number>&{
  kode_prodi:string;nama_prodi:string;jenis_kip:Jenis|null;kuota:number|null;revisi:string|null;
};
type Pilihan={jenis:Jenis|null;kelompok:Kelompok;prodi?:Baris};
type Calon={id:string;nama:string;nomor:string;kode_prodi:string;status:keyof typeof status};
type Props={db:Klien;tahun:number;bukaDetail:BukaDetailCalon;perHalaman:number};

export async function bacaKuotaKip(db:Klien,tahun:number):Promise<Baris[]>{
  const {data,error}=await db.rpc('kuota_kip_pmb',{p_tahun:tahun});
  if(error)throw Error(error.message);
  return data??[];
}

function EditKuota({db,tahun,jenis,daftar,tutup}:Pick<Props,'db'|'tahun'>&{
  jenis:Jenis;daftar:Baris[];tutup:(sukses?:boolean)=>void;
}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [nilai,setNilai]=useState(()=>daftar.map(b=>String(b.kuota??'')));
  const [galat,setGalat]=useState(''),[sibuk,setSibuk]=useState(false);
  useEffect(()=>{dialog.current?.showModal()},[]);
  const periksa=daftar.map((b,i)=>nilai[i]===''?b.kuota!=null:
    !/^\d+$/.test(nilai[i])||Number(nilai[i])<b.ditetapkan||Number(nilai[i])>2147483647);
  const perubahan=daftar.flatMap((b,i)=>nilai[i]===''||Number(nilai[i])===b.kuota?[]:
    [{jenis_kip:jenis,kode_prodi:b.kode_prodi,revisi:b.revisi,kuota:Number(nilai[i])}]);
  async function simpan(){
    if(!perubahan.length||sibuk||periksa.some(Boolean))return;
    setSibuk(true);setGalat('');
    try{
      const {error}=await db.rpc('simpan_kuota_kip_pmb',{p_tahun:tahun,p_data:perubahan});
      if(error)throw Error(error.message);
      tutup(true);
    }catch(e){setGalat(e instanceof Error?e.message:'Kuota belum tersimpan.');setSibuk(false)}
  }
  return <dialog className={'pmb-confirm-dialog '+styles.dialog} ref={dialog} aria-labelledby="edit-kuota"
    onCancel={e=>{e.preventDefault();if(!sibuk)tutup()}}>
    <form noValidate className={styles.isi} onSubmit={e=>{e.preventDefault();void simpan()}}>
      <h2 id="edit-kuota">Atur kuota KIP {jenisKip[jenis]} · {tahun}/{tahun+1}</h2>
      <p>Kosong berarti belum diatur. Isi 0 jika tidak ada kuota. Kuota minimal mengikuti jumlah yang sudah ditetapkan.</p>
      {daftar.map((b,i)=><label className={styles.isian} key={b.kode_prodi}>
        <span>{b.nama_prodi}<small>{b.ditetapkan} ditetapkan</small>
          {periksa[i]&&<small role="alert">Isi angka bulat antara {b.ditetapkan} dan 2.147.483.647.</small>}</span>
        <input type="text" aria-invalid={periksa[i]} inputMode="numeric" placeholder="—" disabled={sibuk}
          required={b.kuota!=null} value={nilai[i]} aria-label={'Kuota '+b.nama_prodi}
          onChange={e=>setNilai(nilai.map((v,n)=>n===i?e.target.value:v))}/>
      </label>)}
      {galat&&<div className="v2-error" role="alert">{galat}</div>}
      <div className="pmb-confirm-actions">
        <button type="button" disabled={sibuk} onClick={()=>tutup()}>Batal</button>
        <button type="submit" className="v2-primary" disabled={sibuk||!perubahan.length||periksa.some(Boolean)}>{sibuk?'Menyimpan…':'Simpan kuota'}</button>
      </div>
    </form>
  </dialog>;
}

function Rincian({db,tahun,pilihan:p,daftar,perHalaman,bukaDetail,tutup}:Props&{
  pilihan:Pilihan;daftar:Baris[];tutup:()=>void;
}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [calon,setCalon]=useState<Calon[]|null>(null),[galat,setGalat]=useState('');
  const [halaman,setHalaman]=useState(0),[cari,setCari]=useState('');
  useEffect(()=>{
    dialog.current?.showModal();
    let aktif=true;
    void db.rpc('rincian_kuota_kip_pmb',{
      p_tahun:tahun,p_jenis:p.jenis,p_prodi:p.prodi?.kode_prodi??null,p_kelompok:p.kelompok
    }).then(({data,error})=>{
      if(!aktif)return;
      if(error)setGalat(error.message);
      else setCalon(data??[]);
    });
    return()=>{aktif=false};
  },[db,tahun,p]);
  const namaJenis=p.jenis?'KIP '+jenisKip[p.jenis]:'Jenis KIP belum dipilih';
  const hasil=(calon??[]).filter(c=>(c.nomor+' '+c.nama).toLowerCase().includes(cari.trim().toLowerCase()));
  const awal=halaman*perHalaman;
  const labelProdi=p.kelompok==='pendaftar'?'Pilihan pertama':'Prodi pencalonan';
  function pindah(n:number){setHalaman(n);dialog.current?.scrollTo(0,0)}
  return <dialog className={'pmb-confirm-dialog '+styles.dialog} ref={dialog} aria-labelledby="judul-rincian-kuota"
    onCancel={e=>{e.preventDefault();tutup()}} onClick={e=>{if(e.currentTarget===e.target)tutup()}}>
    <div className={styles.isi}>
      <div className={styles.baris}>
        <h2 id="judul-rincian-kuota">{kelompok[p.kelompok]} · {namaJenis}</h2>
        <button type="button" onClick={tutup}>Tutup</button>
      </div>
      <p>{p.prodi?.nama_prodi||'Semua prodi'} · {tahun}/{tahun+1}</p>
      {galat?<p role="alert">{galat}</p>:!calon?<p role="status">Memuat rincian…</p>:<>
        <label>Cari calon<input type="search" value={cari} placeholder="Nama atau nomor PMB"
          onChange={e=>{setCari(e.target.value);setHalaman(0)}}/></label>
        {!hasil.length?<p role="status">Tidak ada calon yang sesuai.</p>:<>
          <div className="v2-scroll"><table className={'portal-responsive-table '+styles.rincian}>
            <thead><tr><th>No. PMB</th><th>Nama calon</th><th>{labelProdi}</th><th>Status KIP</th></tr></thead>
            <tbody>{hasil.slice(awal,awal+perHalaman).map(c=>{
              const prodi=daftar.find(b=>b.kode_prodi===c.kode_prodi)?.nama_prodi||c.kode_prodi;
              const detail=pemicuDetailCalon({id:c.id,nomor:c.nomor,nama:c.nama,tambahan:{
                'Jenis KIP':p.jenis?jenisKip[p.jenis]:'Belum dipilih',[labelProdi]:prodi,'Status KIP':status[c.status]
              }},bukaDetail);
              return <tr key={c.id} {...detail.baris}>
                <td data-label="No. PMB">{c.nomor}</td>
                <th data-label="Nama calon" scope="row">{detail.nama}</th>
                <td data-label={labelProdi}>{prodi}</td>
                <td data-label="Status KIP">{status[c.status]}</td>
              </tr>;
            })}</tbody>
          </table></div>
          <div className="nim-pagination">
            <span>{awal+1}–{Math.min(awal+perHalaman,hasil.length)} dari {hasil.length} calon</span>
            <div>
              <button type="button" disabled={!awal} onClick={()=>pindah(halaman-1)}>Sebelumnya</button>
              <button type="button" disabled={awal+perHalaman>=hasil.length} onClick={()=>pindah(halaman+1)}>Berikutnya</button>
            </div>
          </div>
        </>}
      </>}
    </div>
  </dialog>;
}

function capaian(terisi:number,kuota:number|null){
  if(!kuota)return '—';
  if(terisi===kuota)return '100%';
  return Math.min(99.9,Math.round(terisi*1000/kuota)/10).toLocaleString('id-ID')+'%';
}

const seri={kuota:'Kuota',pendaftar:'Pendaftar',dicalonkan:'Dicalonkan'};
const metrik=Object.keys(seri) as (keyof typeof seri)[];
function batasGrafik(maksimum:number){
  // Empat interval dengan penanda bilangan bulat, termasuk untuk prodi kecil.
  const skala=10**Math.floor(Math.log10(Math.max(1,maksimum/4)));
  const langkah=[1,2,2.5,5,10].map(n=>n*skala).find(n=>Number.isInteger(n)&&n*4>=maksimum);
  return 4*(langkah??skala*10);
}
function ukuran(nilai:number|null,batas:number|null){
  return {'--ukuran':(batas?Math.min(100,100*(nilai??0)/batas):0)+'%'} as CSSProperties;
}

function GrafikKuota({daftar,kuota,terisi,sisa,buka}:{
  daftar:Baris[];kuota:number|null;terisi:number;sisa:number|null;buka:(k:Kelompok,b:Baris)=>void;
}){
  const maksimum=batasGrafik(Math.max(...daftar.flatMap(b=>metrik.map(k=>b[k]??0))));
  const lengkap=!daftar.some(b=>b.kuota==null&&b.ditetapkan>0);
  const target=lengkap?kuota:null;
  return <div className={styles.grafik} role="group" aria-label="Grafik kuota KIP">
    <figure className={styles.banding} aria-label="Pendaftar dan pencalonan per prodi"
      style={{'--padat':daftar.length>6||maksimum>=1000?'ya':'tidak'} as CSSProperties}>
      <figcaption>Pendaftar dan pencalonan per prodi</figcaption>
      <div className={styles.legenda}>
        {metrik.map(k=><span key={k}><i className={styles[k]}/>{seri[k]}</span>)}
      </div>
      <div className={styles.plot}>
        <div className={styles.sumbu} aria-hidden="true">
          {[4,3,2,1,0].map(i=><span key={i}>{maksimum*i/4}</span>)}
        </div>
        {daftar.map(b=><div className={styles.grup} key={b.kode_prodi}>
          <span className={styles.nama}>{b.nama_prodi}</span>
          <div className={styles.kolom}>
            {metrik.map(k=>{
              const n=b[k], label=seri[k]+' · '+b.nama_prodi+' · '+(n??'Belum diatur');
              const isi=<span className={styles[k]} style={ukuran(n,maksimum)}><b>{n??'—'}</b></span>;
              return k!=='kuota'&&n?
                <button type="button" key={k} className={styles.batang} title={label} aria-label={'Grafik '+label}
                  aria-haspopup="dialog" onClick={()=>buka(k,b)}>{isi}</button>:
                <span key={k} className={styles.batang} title={label} role="img" aria-label={label}>{isi}</span>;
            })}
          </div>
        </div>)}
      </div>
    </figure>
    <figure className={styles.capaian} aria-label="Capaian kuota per prodi">
      <figcaption>Capaian kuota per prodi</figcaption>
      <div className={styles.ikhtisar}>
        <div className={styles.cincin} style={ukuran(terisi,target)}>
          <strong>{capaian(terisi,target)}</strong>
        </div>
        <div className={styles.legenda}>
          <span><i className={styles.ditetapkan}/><b>{terisi}</b> ditetapkan</span>
          {target?<span><i className={styles.sisa}/><b>{sisa}</b> kursi tersisa</span>:
            <span>{kuota==null?'Kuota belum diatur':!lengkap?'Kuota belum lengkap':'Kuota 0 kursi'}</span>}
        </div>
      </div>
      <div className={styles.isianGrafik}>
        {daftar.map(b=>{
          const isi=<><span>{b.nama_prodi}</span>
            <span>{b.ditetapkan} / {b.kuota??'—'}</span>
            <b>{b.kuota==null?'Belum diatur':capaian(b.ditetapkan,b.kuota)}</b>
            <span className={styles.lintasan} aria-hidden="true"><span style={ukuran(b.ditetapkan,b.kuota)}/></span></>;
          const label='Ditetapkan · '+b.nama_prodi+' · '+b.ditetapkan;
          return b.ditetapkan?
            <button key={b.kode_prodi} data-prodi={b.kode_prodi} type="button" className={styles.prodi} aria-haspopup="dialog"
              aria-label={'Grafik '+label} title={label} onClick={()=>buka('ditetapkan',b)}>{isi}</button>:
            <div key={b.kode_prodi} data-prodi={b.kode_prodi} className={styles.prodi}>{isi}</div>;
        })}
      </div>
    </figure>
  </div>;
}

export function KuotaKip(props:Props){
  const {db,tahun}=props;
  const [data,setData]=useState<Baris[]|null>(null),[versi,setVersi]=useState(0);
  const [jenis,setJenis]=useState<Jenis>('reguler'),[edit,setEdit]=useState(false);
  const [pilihan,setPilihan]=useState<Pilihan|null>(null);
  const [galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
  useEffect(()=>{
    if(edit||pilihan)return;
    let aktif=true,sibuk=false;
    async function baca(){
      if(sibuk||document.hidden)return;
      sibuk=true;
      try{
        const baru=await bacaKuotaKip(db,tahun);
        if(aktif){setData(baru);setGalat('')}
      }catch(e){if(aktif)setGalat(e instanceof Error?e.message:'Kuota belum dapat dimuat.')}
      finally{sibuk=false}
    }
    void baca();
    const timer=window.setInterval(baca,30000);
    window.addEventListener('focus',baca);
    document.addEventListener('visibilitychange',baca);
    return()=>{aktif=false;window.clearInterval(timer);window.removeEventListener('focus',baca);document.removeEventListener('visibilitychange',baca)};
  },[db,tahun,edit,pilihan,versi]);

  if(galat)return <p role="alert" className="v2-error">{galat} <button type="button" onClick={()=>setVersi(v=>v+1)}>Coba lagi</button></p>;
  if(!data)return <p role="status">Memuat kuota…</p>;
  const daftar=data.filter(b=>b.jenis_kip===jenis);
  const tanpaJenis=data.filter(b=>!b.jenis_kip).reduce((n,b)=>n+b.pendaftar,0);
  const belum=daftar.filter(b=>b.kuota==null);
  const jumlah=(k:Kelompok|'kuota')=>daftar.reduce((n,b)=>n+(b[k]??0),0);
  const kuota=belum.length===daftar.length?null:jumlah('kuota');
  const terisi=jumlah('ditetapkan');
  const sisa=kuota==null?null:kuota-daftar.filter(b=>b.kuota!=null).reduce((n,b)=>n+b.ditetapkan,0);
  function angka(k:Kelompok,b?:Baris){
    const n=b?b[k]:jumlah(k);
    return n?<button className={styles.angka} type="button" aria-haspopup="dialog"
      aria-label={kelompok[k]+' · '+(b?.nama_prodi??'Semua prodi')+' · '+n} onClick={()=>setPilihan({jenis,kelompok:k,prodi:b})}>{n}</button>:0;
  }
  return <section className={'v2-panel '+styles.panel} aria-label="Monitoring kuota KIP">
    <div className={styles.baris}>
      <div role="group" aria-label="Jenis KIP" className={styles.jenis}>
        {(['reguler','aspirasi'] as const).map(j=><button key={j} type="button" aria-pressed={j===jenis}
          className={j===jenis?'v2-primary':''} onClick={()=>{setJenis(j);setPesan('')}}>KIP {jenisKip[j]}</button>)}
      </div>
      <div className={styles.jenis}>
        {!!tanpaJenis&&<button type="button" aria-haspopup="dialog" onClick={()=>setPilihan({jenis:null,kelompok:'pendaftar'})}>
          {tanpaJenis} pendaftar belum memiliki jenis KIP
        </button>}
        {!!daftar.length&&<button type="button" className="v2-primary" aria-haspopup="dialog" onClick={()=>{setPesan('');setEdit(true)}}>Atur kuota</button>}
      </div>
    </div>
    {pesan&&<p role="status" className="v2-success">{pesan}</p>}
    {!daftar.length?<p>Belum ada prodi untuk tahun akademik ini.</p>:<>
      <div className={styles.total}>
        <div>Kuota<strong>{kuota??'—'}</strong></div>
        <div>Pendaftar<strong>{angka('pendaftar')}</strong></div>
        <div>Dicalonkan<strong>{angka('dicalonkan')}</strong></div>
        <div>Ditetapkan<strong>{angka('ditetapkan')}</strong></div>
        <div>Sisa kuota<strong>{sisa??'—'}</strong></div>
        <div>Capaian<strong>{belum.some(b=>b.ditetapkan)?'—':capaian(terisi,kuota)}</strong></div>
      </div>
      {belum.length>0&&<p className={styles.peringatan}>Kuota {belum.length} prodi belum diatur dan belum masuk total. Atur kuota sebelum menetapkan penerima.</p>}
      <GrafikKuota daftar={daftar} kuota={kuota} terisi={terisi} sisa={sisa} buka={(k,b)=>setPilihan({jenis,kelompok:k,prodi:b})}/>
      <small>Pilih batang pendaftar, pencalonan, atau penetapan untuk melihat nama calon. Pendaftar dihitung dari pilihan pertama. Pencalonan mengikuti prodi tujuan dan mencakup penerima yang sudah ditetapkan. Hanya penetapan yang memakai kuota.</small>
      <div className="v2-scroll">
        <table aria-label={'Kuota KIP '+jenisKip[jenis]+' per prodi'} className={'portal-responsive-table '+styles.tabel}>
          <thead><tr>{['Program studi','Kuota','Pendaftar','Dicalonkan','Ditetapkan','Capaian','Sisa'].map(k=><th scope="col" key={k}>{k}</th>)}</tr></thead>
          <tbody>{daftar.map(b=>{
            const s=b.kuota==null?null:b.kuota-b.ditetapkan;
            const hampir=s!=null&&b.kuota&&s<=b.kuota*.1;
            return <tr key={b.kode_prodi}>
              <th scope="row" className="portal-table-name">{b.nama_prodi}</th>
              <td data-label="Kuota">{b.kuota??'Belum diatur'}</td>
              <td data-label="Pendaftar">{angka('pendaftar',b)}</td>
              <td data-label="Dicalonkan">{angka('dicalonkan',b)}</td>
              <td data-label="Ditetapkan">{angka('ditetapkan',b)}</td>
              <td data-label="Capaian">{capaian(b.ditetapkan,b.kuota)}</td>
              <td data-label="Sisa"><strong className={hampir?styles.peringatan:undefined}>
                {s===0&&b.kuota?'Penuh':s??'—'}
              </strong></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </>}
    {edit&&<EditKuota db={db} tahun={tahun} jenis={jenis} daftar={daftar} tutup={sukses=>{
      setEdit(false);if(sukses){setData(null);setPesan('Kuota KIP '+jenisKip[jenis]+' tersimpan.')}
    }}/>}
    {pilihan&&<Rincian {...props} daftar={data} pilihan={pilihan} tutup={()=>setPilihan(null)}/>}
  </section>;
}
