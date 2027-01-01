'use client';

import {PemilihWaktu} from '@/components/PemilihWaktu';
import {useEffect, useMemo, useState} from 'react';
import {useOrbitBusy} from '@/components/OrbitDot';
import {createPmbClient} from '@/lib/supabase';
import styles from './RplPengelolaPanel.module.css';
import kontrol from './RplKontrol.module.css';

type Jadwal = {jadwal:string; lokasi:string; catatan:string|null};
type Koordinasi = {telepon:string|null; email:string|null; wawancara:Jadwal|null};
type Berkas = {id:string; jenis:string; kategori:string; nama:string; versi:number; status:string};
type Aturan = {kode:string; nama:string};

const formatWib = new Intl.DateTimeFormat('id-ID', {
  dateStyle:'full', timeStyle:'short', timeZone:'Asia/Jakarta',
});
const statusBerkas:Record<string,string> = {
  sesuai:'Sesuai', perbaiki:'Perlu perbaikan', menunggu:'Menunggu pemeriksaan',
};

function RingkasanJadwal({jadwal}:{jadwal:Jadwal}) {
  return <div className={styles.jadwal}>
    <strong>{formatWib.format(new Date(jadwal.jadwal))} WIB</strong>
    <div>{/^https?:\/\//i.test(jadwal.lokasi)
      ? <a href={jadwal.lokasi} target="_blank" rel="noopener noreferrer">{jadwal.lokasi}</a>
      : jadwal.lokasi}</div>
    {jadwal.catatan&&<div>{jadwal.catatan}</div>}
  </div>;
}

export function RplJadwalWawancara({id,status}:{id:string;status:string}) {
  const db = useMemo(createPmbClient, []);
  const [jadwal,setJadwal] = useState<Jadwal|null>(null);
  useEffect(()=>{
    let aktif=true;
    void db.rpc('rpl_koordinasi_wawancara',{p_pengajuan:id}).then(({data})=>{
      if(aktif) setJadwal((data as Koordinasi|null)?.wawancara??null);
    });
    return ()=>{aktif=false};
  },[db,id,status]);
  if(!jadwal) return null;
  return <section className="v2-panel"><h2>Jadwal wawancara RPL</h2><RingkasanJadwal jadwal={jadwal}/></section>;
}

export function RplPengelolaPanel({id,onChange}:{id:string;onChange:()=>Promise<void>}) {
  const db = useMemo(createPmbClient, []);
  const [data,setData]=useState<Koordinasi|null>(null);
  const [berkas,setBerkas]=useState<Berkas[]|null>(null);
  const [aturan,setAturan]=useState<Aturan[]>([]);
  const [form,setForm]=useState(false);
  const [waktu,setWaktu]=useState('');
  const [lokasi,setLokasi]=useState('');
  const [catatan,setCatatan]=useState('');
  const [galat,setGalat]=useState('');
  const [pesan,setPesan]=useState('');
  const [sibuk,setSibuk]=useOrbitBusy('Memproses pengajuan RPL…');

  useEffect(()=>{
    let aktif=true;
    void Promise.all([
      db.rpc('rpl_koordinasi_wawancara',{p_pengajuan:id}),
      db.rpc('rpl_detail_pengajuan',{p_pengajuan:id}),
      db.rpc('rpl_daftar_syarat_berkas'),
    ]).then(([kontak,detail,syarat])=>{
      if(!aktif)return;
      if(kontak.error||detail.error||!kontak.data||!detail.data){
        setGalat('Kontak atau berkas calon belum dapat dimuat.');
        return;
      }
      setData(kontak.data as Koordinasi);
      const terbaru=new Map<string,Berkas>();
      for(const item of (detail.data.berkas??[]) as Berkas[]){
        const key=item.kategori+':'+item.jenis;
        if((terbaru.get(key)?.versi??0)<item.versi) terbaru.set(key,item);
      }
      setBerkas([...terbaru.values()].sort((a,b)=>a.jenis.localeCompare(b.jenis,'id',{numeric:true})));
      if(Array.isArray(syarat.data))setAturan(syarat.data);
    });
    return ()=>{aktif=false};
  },[db,id]);

  function editJadwal(){
    const jadwal=data?.wawancara;
    setWaktu(jadwal?new Date(new Date(jadwal.jadwal).getTime()+7*3600000).toISOString().slice(0,16):'');
    setLokasi(jadwal?.lokasi??'');
    setCatatan(jadwal?.catatan??'');
    setForm(true);
    setPesan('');
    setGalat('');
  }

  async function simpanJadwal(batal=false) {
    if(!batal&&(!waktu||!lokasi.trim()))return;
    setSibuk(true);
    setGalat('');
    setPesan('');
    try {
      const jadwal=batal?null:waktu+':00+07:00';
      const {error}=await db.rpc('rpl_simpan_jadwal_pengelola',{
        p_pengajuan:id,p_jadwal:jadwal,p_lokasi:lokasi.trim(),p_catatan:catatan.trim(),
      });
      if(error){setGalat(error.message);return;}
      setData(previous=>previous&&{...previous,wawancara:jadwal?{jadwal,lokasi:lokasi.trim(),catatan:catatan.trim()}:null});
      setForm(false);
      setPesan(batal?'Jadwal wawancara dibatalkan.':'Jadwal tersimpan dan tampil di akun calon.');
    } finally {setSibuk(false);}
  }

  async function bukaBerkas(berkasId:string){
    setGalat('');
    try {
      const {data:{session}}=await db.auth.getSession();
      if(!session)throw new Error('Silakan masuk kembali.');
      const response=await fetch('/api/rpl/berkas?id='+encodeURIComponent(berkasId),{
        headers:{Authorization:'Bearer '+session.access_token},cache:'no-store',
      });
      if(!response.ok)throw new Error('Berkas belum dapat dibuka.');
      const url=URL.createObjectURL(await response.blob());
      window.open(url,'_blank','noopener,noreferrer');
      window.setTimeout(()=>URL.revokeObjectURL(url),60000);
    } catch(error){setGalat(error instanceof Error?error.message:'Berkas belum dapat dibuka.');}
  }

  async function teruskan(){
    setSibuk(true);
    setGalat('');
    try {
      const {error}=await db.rpc('rpl_teruskan_kaprodi',{p_pengajuan:id});
      if(error){setGalat(error.message);return;}
      await onChange();
    } finally {setSibuk(false);}
  }

  return <section className={`v2-panel ${styles.panel}`}>
    <h2>Tahap Pengelola RPL</h2>
    <div className={styles.kontak}>
      <div><strong>Telepon calon</strong>{data?.telepon?<a href={'tel:'+data.telepon}>{data.telepon}</a>:<span>{data?'Belum tersedia':'–'}</span>}</div>
      <div><strong>Email calon</strong>{data?.email?<a href={'mailto:'+data.email}>{data.email}</a>:<span>{data?'Belum tersedia':'–'}</span>}</div>
    </div>
    <div><h3>Berkas calon</h3>
      {!berkas?<p>Daftar berkas belum tampil.</p>:!berkas.length?<p>Belum ada berkas.</p>:
        <div className="v2-scroll"><table className={styles.tabel}>
          <thead><tr><th scope="col">Dokumen</th><th scope="col">Status</th><th scope="col">Tindakan</th></tr></thead>
          <tbody>{berkas.map(item=><tr key={item.id}>
            <th scope="row">{aturan.find(a=>a.kode===item.jenis)?.nama??item.jenis.toUpperCase()}<small>{item.nama} · Versi {item.versi}</small></th>
            <td>{statusBerkas[item.status]??item.status}</td>
            <td><button type="button" onClick={()=>void bukaBerkas(item.id)} aria-label={'Lihat '+item.nama}>Lihat</button></td>
          </tr>)}</tbody>
        </table></div>}
    </div>
    <div><h3>Wawancara</h3>
      {data?.wawancara?<RingkasanJadwal jadwal={data.wawancara}/>:<p>Jadwalkan jika calon perlu diwawancarai.</p>}
      {form?<form className={styles.form} onSubmit={event=>{event.preventDefault();void simpanJadwal()}}>
        <label>Tanggal dan jam (WIB)<PemilihWaktu type="datetime-local" required value={waktu} onChange={e=>setWaktu(e.target.value)}/></label>
        <label>Lokasi atau tautan<input required maxLength={500} value={lokasi} onChange={e=>setLokasi(e.target.value)}/></label>
        <label className={styles.lebar}>Catatan untuk calon<textarea maxLength={1000} value={catatan} onChange={e=>setCatatan(e.target.value)}/></label>
        <div className={kontrol.aksi}><button type="submit" className="v2-primary" disabled={sibuk}>Simpan jadwal</button>
          <button type="button" disabled={sibuk} onClick={()=>setForm(false)}>Tutup isian</button></div>
      </form>:<div className={kontrol.aksi}>
        <button type="button" disabled={sibuk||!data} onClick={editJadwal}>{data?.wawancara?'Ubah jadwal':'Jadwalkan wawancara'}</button>
        {data?.wawancara&&<button type="button" disabled={sibuk} onClick={()=>void simpanJadwal(true)}>Batalkan wawancara</button>}
        <button type="button" className="v2-primary" disabled={sibuk} onClick={()=>void teruskan()}>Teruskan ke Kaprodi</button>
      </div>}
    </div>
    {galat&&<p role="alert" className="v2-error">{galat}</p>}
    {pesan&&<p role="status" className="v2-info">{pesan}</p>}
  </section>;
}

