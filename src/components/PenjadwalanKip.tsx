'use client';

import {PemilihWaktu} from '@/components/PemilihWaktu';
import {useEffect,useRef,useState} from 'react';
import {formatTanggalWaktuId,tanggalHariIniWib} from '@/lib/format-tanggal-id';
import type {createPmbClient} from '@/lib/supabase';
import {ConfirmDialog} from './ConfirmDialog';
import {useToast} from './Toast';
import {pemicuDetailCalon,type BukaDetailCalon} from './ModalDetailCalon';
import {useOrbitBusy} from './OrbitDot';
import styles from './PenjadwalanKip.module.css';

const kegiatanKip={tpa:'TPA',wawancara:'Wawancara'};
const hasil={belum:'Belum wawancara',pending:'Perlu wawancara ulang',lulus:'Layak dicalonkan',tidak_lulus:'Tidak layak'};
type Kegiatan=keyof typeof kegiatanKip;
type Riwayat={
  kegiatan:Kegiatan; jadwal_baru:string; jadwal_lama:string|null; dicatat_pada:string;
  nilai_lama:number|null; hasil_lama:keyof typeof hasil|null; catatan_lama:string|null;
};
type Peserta={
  id:string; nomor:string; nama:string; kode_prodi:string; revisi:string|null;
  jadwal_tpa:string|null; nilai_tpa:number|null; jadwal_wawancara:string|null;
  hasil_wawancara:keyof typeof hasil; riwayat:Riwayat[];
};
type Props={db:ReturnType<typeof createPmbClient>;tahun:number;namaProdi:(kode:string)=>string;perHalaman:number;bukaDetail:BukaDetailCalon};
const waktuWib=(s:string)=>formatTanggalWaktuId(s)+' WIB';
const filterStatus={semua:'Semua peserta',belum:'Belum dijadwalkan',terjadwal:'Terjadwal',lewat:'Jadwal lewat tanpa hasil',dinilai:'Sudah ada hasil'};

function RiwayatJadwal({peserta,kegiatan}:{peserta:Peserta;kegiatan:Kegiatan}){
  const entries=peserta.riwayat.filter(r=>r.kegiatan===kegiatan);
  if(!entries.length)return <>—</>;
  return <details className={styles.riwayat}>
    <summary>Riwayat ({entries.length})</summary>
    {entries.map((r,i)=><div key={r.dicatat_pada+i}>
      <strong>{r.jadwal_lama||r.nilai_lama!=null||r.hasil_lama&&r.hasil_lama!=='belum'?'Jadwal ulang':'Jadwal awal'}</strong>
      <div>{waktuWib(r.jadwal_baru)}</div>
      {r.jadwal_lama&&<div>Sebelumnya {waktuWib(r.jadwal_lama)}</div>}
      {r.nilai_lama!=null&&<div>Nilai lama · {r.nilai_lama}</div>}
      {r.hasil_lama&&r.hasil_lama!=='belum'&&<div>Hasil lama · {hasil[r.hasil_lama]}</div>}
      {r.catatan_lama&&<div>Catatan · {r.catatan_lama}</div>}
      <small>Diubah {waktuWib(r.dicatat_pada)}</small>
    </div>)}
  </details>;
}

export function PenjadwalanKip({db,tahun,namaProdi,perHalaman,bukaDetail}:Props){
  const toast=useToast();
  const [daftar,setDaftar]=useState<Peserta[]>([]);
  const [versi,setVersi]=useState(0),[muat,setMuat]=useState(true);
  const [kegiatan,setKegiatan]=useState<Kegiatan>('tpa');
  const [cari,setCari]=useState(''),[filter,setFilter]=useState('semua'),[halaman,setHalaman]=useState(0);
  const [pilih,setPilih]=useState(new Set<string>());
  const [tanggal,setTanggal]=useState(''),[jam,setJam]=useState('');
  const [galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
  const [konfirmasi,setKonfirmasi]=useState(false);
  const [sibuk,setSibuk]=useOrbitBusy('Menyimpan jadwal KIP…');
  const [sekarang,setSekarang]=useState(()=>Date.now());
  const bagian=useRef<HTMLElement>(null);
  useEffect(()=>{
    let aktif=true;
    void db.rpc('daftar_jadwal_kip_pmb',{p_tahun:tahun}).then(({data,error})=>{
      if(!aktif)return;
      if(error)setGalat('Peserta belum dapat dimuat. Coba muat ulang.');
      else setDaftar(data??[]);
      setMuat(false);
    });
    const timer=setInterval(()=>setSekarang(Date.now()),60000);
    return()=>{aktif=false;clearInterval(timer)};
  },[db,tahun,versi]);
  function muatUlang(){
    setPilih(new Set());setMuat(true);setGalat('');setDaftar([]);setVersi(v=>v+1);
  }
  const label=kegiatanKip[kegiatan],tpa=kegiatan==='tpa';
  const jadwal=(p:Peserta)=>tpa?p.jadwal_tpa:p.jadwal_wawancara;
  const adaHasil=(p:Peserta)=>tpa?p.nilai_tpa!=null:p.hasil_wawancara!=='belum';
  function status(p:Peserta){
    if(adaHasil(p))return 'dinilai';
    const waktu=jadwal(p);
    return !waktu?'belum':Date.parse(waktu)<sekarang?'lewat':'terjadwal';
  }
  const kata=cari.trim().toLowerCase();
  const daftarTampil=daftar.filter(p=>(filter==='semua'||filter===status(p))&&
    [p.nama,p.nomor,namaProdi(p.kode_prodi)].join(' ').toLowerCase().includes(kata));
  const halamanAkhir=Math.max(0,Math.ceil(daftarTampil.length/perHalaman)-1);
  const aktif=Math.min(halaman,halamanAkhir);
  const baris=daftarTampil.slice(aktif*perHalaman,(aktif+1)*perHalaman);
  const dicentang=baris.filter(p=>pilih.has(p.id)).length;
  const terpilih=daftar.filter(p=>pilih.has(p.id));
  const ulang=terpilih.filter(p=>jadwal(p)||adaHasil(p)).length;
  const waktu=tanggal&&jam?tanggal+'T'+jam+':00+07:00':'';
  function centang(peserta:Peserta[],ya:boolean){
    const ids=new Set(pilih);
    for(const p of peserta){if(ya)ids.add(p.id);else ids.delete(p.id)}
    setPilih(ids);setPesan('');setGalat('');
  }
  function periksa(){
    setPesan('');setGalat('');
    if(!waktu||!(Date.parse(waktu)>Date.now())){setGalat('Pilih tanggal dan jam yang akan datang dalam WIB.');return;}
    const bentrok=terpilih.find(p=>[p.jadwal_tpa,p.jadwal_wawancara].some(s=>s&&Date.parse(s)===Date.parse(waktu)));
    if(bentrok){setGalat('Jadwal sama atau bertabrakan untuk '+bentrok.nama+'. Pilih waktu lain.');return;}
    setKonfirmasi(true);
  }
  async function simpan(){
    if(sibuk||!terpilih.length)return;
    setSibuk(true);setKonfirmasi(false);
    try{
      const {data,error}=await db.rpc('jadwalkan_kip_pmb',{p_tahun:tahun,p_kegiatan:kegiatan,
        p_jadwal:waktu,p_peserta:terpilih.map(({id,revisi})=>({id,revisi}))});
      if(error)throw Error(error.code==='P0001'?error.message:'Jadwal belum dapat dikonfirmasi. Muat ulang untuk memeriksa.');
      setPesan('Jadwal '+label+' untuk '+data+' peserta tersimpan · '+waktuWib(waktu)+'.');
      toast('sukses','Jadwal '+label+' berhasil disimpan.');
      setTanggal('');setJam('');muatUlang();
    }catch(e){
      setGalat(e instanceof Error?e.message:'Gagal menyimpan jadwal. Periksa kembali daftar peserta.');
      toast('galat','Jadwal '+label+' belum dapat dikonfirmasi.');
    }
    finally{setSibuk(false)}
  }
  return <section ref={bagian} className={'v2-panel '+styles.panel} aria-label="Penjadwalan seleksi KIP">
    <div className={styles.baris}>
      <div role="group" aria-label="Kegiatan seleksi" className={styles.kegiatan}>
        {(Object.keys(kegiatanKip) as Kegiatan[]).map(k=><button key={k} type="button" aria-pressed={k===kegiatan}
          className={k===kegiatan?'v2-primary':''} disabled={sibuk} onClick={()=>{
            if(k===kegiatan)return;
            setKegiatan(k);setPilih(new Set());setFilter('semua');setHalaman(0);
            setTanggal('');setJam('');setPesan('');setGalat('');
          }}>{kegiatanKip[k]}</button>)}
      </div>
      <button type="button" disabled={muat||sibuk} onClick={()=>{setPesan('');muatUlang()}}>Muat ulang</button>
    </div>
    <p>Centang pendaftar KIP yang belum dicalonkan, lalu pilih waktu {label}. Hasil baru diisi di tab Seleksi.</p>
    <div className={styles.filter}>
      <label>Cari peserta<input type="search" placeholder="Nama, nomor PMB, atau prodi" value={cari} onChange={e=>{setCari(e.target.value);setHalaman(0)}}/></label>
      <label>Status {label}<select value={filter} onChange={e=>{setFilter(e.target.value);setHalaman(0)}}>
        {Object.entries(filterStatus).map(([kode,teks])=><option key={kode} value={kode}>{teks}</option>)}
      </select></label>
    </div>
    <form className={styles.atur} onSubmit={e=>{e.preventDefault();periksa()}}>
      <label>Tanggal {label}<PemilihWaktu required type="date" min={tanggalHariIniWib()} value={tanggal} onChange={e=>{setTanggal(e.target.value);setGalat('')}}/></label>
      <label>Jam (WIB)<PemilihWaktu required type="time" value={jam} onChange={e=>{setJam(e.target.value);setGalat('')}}/></label>
      <button type="submit" className="v2-primary" disabled={!terpilih.length||sibuk||muat||!waktu}>
        {ulang===terpilih.length&&ulang?'Jadwalkan ulang':'Simpan jadwal'} ({terpilih.length})
      </button>
    </form>
    {terpilih.length>0&&<div className={styles.baris}>
      <details className={styles.pilihan}><summary>{terpilih.length} dipilih{ulang?' · '+ulang+' dijadwalkan ulang':''}</summary>
        <ul>{terpilih.map(p=><li key={p.id}>{p.nomor} · {p.nama}{(jadwal(p)||adaHasil(p))?' · Ulang':''}</li>)}</ul>
      </details>
      <button type="button" onClick={()=>setPilih(new Set())}>Hapus pilihan</button>
    </div>}
    {galat&&<p className="v2-error" role="alert">{galat}</p>}
    {pesan&&<p className="v2-success" role="status">{pesan}</p>}
    {muat?<p role="status">Memuat peserta…</p>:!baris.length?<p>{daftar.length?'Tidak ada peserta sesuai filter.':'Belum ada peserta yang bisa dijadwalkan.'}</p>:<>
      <label className={styles.centang}><input type="checkbox" checked={dicentang===baris.length}
        ref={el=>{if(el)el.indeterminate=dicentang>0&&dicentang<baris.length}}
        onChange={e=>centang(baris,e.target.checked)}/>Pilih semua di halaman ini ({baris.length})</label>
      <div className="v2-scroll"><table className={'portal-responsive-table '+styles.tabel} aria-label={'Peserta '+label}>
        <thead><tr>{['Peserta','Program studi','Jadwal '+label,'Hasil '+label,'Riwayat'].map(j=><th scope="col" key={j}>{j}</th>)}</tr></thead>
        <tbody>{baris.map(p=>{
          const waktuAktif=jadwal(p);
          const detail=pemicuDetailCalon({id:p.id,nomor:p.nomor,nama:p.nama,tambahan:{
            'Jadwal TPA':p.jadwal_tpa?waktuWib(p.jadwal_tpa):null,
            'Jadwal wawancara':p.jadwal_wawancara?waktuWib(p.jadwal_wawancara):null,
            'Nilai TPA':p.nilai_tpa,'Wawancara':hasil[p.hasil_wawancara],
          }},bukaDetail);
          return <tr key={kegiatan+p.id} data-dipilih={pilih.has(p.id)} {...detail.baris}>
            <th data-label="Peserta" scope="row"><div className={styles.centang}>
              <label><input type="checkbox" aria-label={'Pilih '+p.nama} checked={pilih.has(p.id)} onChange={e=>centang([p],e.target.checked)}/></label>
              <span>{detail.nama}<small>{p.nomor}</small></span>
            </div></th>
            <td data-label="Program studi">{namaProdi(p.kode_prodi)}</td>
            <td data-label={'Jadwal '+label}>{waktuAktif?waktuWib(waktuAktif):'—'}{status(p)==='lewat'&&<small>Jadwal lewat</small>}</td>
            <td data-label={'Hasil '+label}>{tpa?p.nilai_tpa??'—':hasil[p.hasil_wawancara]}</td>
            <td data-label="Riwayat"><RiwayatJadwal peserta={p} kegiatan={kegiatan}/></td>
          </tr>;
        })}</tbody>
      </table></div>
      <div role="navigation" aria-label="Halaman peserta" className="nim-pagination">
        <span>{daftarTampil.length} peserta · Halaman {aktif+1} dari {halamanAkhir+1}</span>
        <div>{[-1,1].map(n=><button type="button" key={n} disabled={aktif+n<0||aktif+n>halamanAkhir}
          onClick={()=>{setHalaman(aktif+n);bagian.current?.scrollIntoView({block:'start'})}}>{n<0?'Sebelumnya':'Berikutnya'}</button>)}</div>
      </div>
    </>}
    <ConfirmDialog open={konfirmasi} title={'Simpan jadwal '+label+'?'} confirmLabel="Ya, simpan"
      description={terpilih.length+' peserta akan melihat jadwal '+waktuWib(waktu)+' di akun PMB.'+
        (ulang?' Untuk '+ulang+' peserta yang dijadwalkan ulang, hasil lama masuk riwayat. Pencalonan menunggu hasil baru.':'')}
      busy={sibuk} onCancel={()=>setKonfirmasi(false)} onConfirm={()=>void simpan()}/>
  </section>;
}


