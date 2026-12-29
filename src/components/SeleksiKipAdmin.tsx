'use client';

import {useEffect,useMemo,useState,type FormEvent} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {BerkasTahap3Admin} from './BerkasTahap3';
import {useOrbitBusy} from './OrbitDot';

type Klien=ReturnType<typeof createPmbClient>;
type Impor={cocok:number;belum_pmb:number;perlu_periksa:number;tersimpan:number;masalah:{baris:number;masalah:string}[]};
type Calon={
  id:string;nomor:string;nama:string;nik:string|null;jenis_kip:'reguler'|'aspirasi'|null;kode_prodi:string;kode_prodi_2:string|null;
  nomor_kip:string|null;desil:string|null;prodi_1:string|null;prodi_2:string|null;
  status_portal:'cocok'|'belum'|'periksa';nilai_tpa:number|null;jadwal_wawancara:string|null;
  hasil_wawancara:string;catatan:string|null;prodi_dicalonkan:string|null;dicalonkan_pada:string|null;
  mundur_pada:string|null;pmb_mundur:boolean;bisa_dicalonkan:boolean;revisi:string|null;
};
const statusPortal={cocok:'Cocok',belum:'Belum ditemukan',periksa:'Perlu diperiksa'};
const hasilWawancara={belum:'Belum wawancara',pending:'Menunggu hasil',lulus:'Lulus',tidak_lulus:'Tidak lulus'};
const labelTahun=(tahun:string)=>tahun+'/'+(Number(tahun)+1);
const perHalaman=20;

function keWib(value:string|null){
  return value?new Date(Date.parse(value)+7*3600000).toISOString().slice(0,16):'';
}

function ImporKip({db,tahun,selesai}:{db:Klien;tahun:string;selesai:()=>void}){
  const [file,setFile]=useState<File|null>(null),[hasil,setHasil]=useState<Impor|null>(null);
  const [sibuk,setSibuk]=useOrbitBusy('Memeriksa ekspor KIP…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
  async function proses(tindakan:'pratinjau'|'simpan'){
    if(!file||sibuk)return;
    setSibuk(true);setGalat('');setPesan('');
    try{
      const {data:{session}}=await db.auth.getSession();
      if(!session)throw Error('Silakan masuk kembali.');
      const form=new FormData();
      form.append('file',file);form.append('tahun',tahun);form.append('tindakan',tindakan);
      const response=await fetch('/api/admin/impor-kip',{method:'POST',headers:{Authorization:'Bearer '+session.access_token},body:form});
      const data=await response.json().catch(()=>null);
      if(!response.ok||!data)throw Error(data?.pesan??'Ekspor KIP belum dapat diproses.');
      if(tindakan==='pratinjau')setHasil(data);
      else{
        setHasil(null);
        setPesan(data.tersimpan+' baris diperbarui. '+data.perlu_periksa+' baris perlu diperiksa. Unggahan ulang dengan data yang sama tidak menambah data.');
        selesai();
      }
    }catch(error){setGalat(error instanceof Error?error.message:'Ekspor tidak dapat diproses.')}
    finally{setSibuk(false)}
  }
  return <details className="v2-prodi"><summary>Impor data KIP Kementerian</summary>
    <p>Unggah ekspor XLSX atau CSV untuk TA {labelTahun(tahun)}. File Excel dari portal KIP bisa langsung diunggah, termasuk nomor pendaftaran dengan titik pemisah.</p>
    <div className="v2-toolbar">
      <label>Ekspor KIP Kementerian<input type="file" accept=".xlsx,.csv" disabled={sibuk}
        onChange={e=>{setFile(e.target.files?.[0]??null);setHasil(null);setPesan('');setGalat('')}}/></label>
      <button type="button" disabled={!file||sibuk} onClick={()=>void proses('pratinjau')}>Pratinjau impor</button>
    </div>
    {galat&&<p className="v2-error" role="alert">{galat}</p>}
    {pesan&&<p className="v2-success" role="status">{pesan}</p>}
    {hasil&&<section className="v2-panel" aria-label="Hasil pratinjau impor">
      <p><strong>{hasil.cocok} cocok · {hasil.belum_pmb} belum ada di PMB · {hasil.perlu_periksa} perlu diperiksa</strong></p>
      {hasil.belum_pmb>0&&<p>Baris yang valid dan belum ada di PMB akan cocok otomatis setelah calon mendaftarkan KIP di UTDI.</p>}
      {hasil.masalah.length>0&&<ul>{hasil.masalah.map(item=><li key={item.baris}>{'Baris '+item.baris+' · '+item.masalah}</li>)}</ul>}
      {hasil.perlu_periksa>hasil.masalah.length&&<p>Menampilkan 50 baris pertama yang perlu diperiksa.</p>}
      <button type="button" className="v2-primary" disabled={sibuk||hasil.cocok+hasil.belum_pmb===0}
        onClick={()=>void proses('simpan')}>Simpan baris valid</button>
    </section>}
  </details>;
}

function DetailKip({db,calon,namaProdi,selesai}:{db:Klien;calon:Calon;namaProdi:(kode:string)=>string;selesai:()=>void}){
  const [nilai,setNilai]=useState(String(calon.nilai_tpa??'')),[jadwal,setJadwal]=useState(keWib(calon.jadwal_wawancara));
  const [hasil,setHasil]=useState(calon.hasil_wawancara),[catatan,setCatatan]=useState(calon.catatan??'');
  const [jenis,setJenis]=useState(calon.jenis_kip??'');
  const [prodi,setProdi]=useState(calon.prodi_dicalonkan??''),[sibuk,setSibuk]=useOrbitBusy('Menyimpan seleksi KIP…');
  const [galat,setGalat]=useState('');
  const terkunci=!calon.bisa_dicalonkan||calon.pmb_mundur||!!calon.mundur_pada;
  const bisaCalonkan=calon.status_portal==='cocok'&&nilai.trim()!==''&&hasil==='lulus'&&!!prodi;
  async function simpan(tindakan:'hasil'|'calonkan'|'mundur'){
    if(sibuk||terkunci)return;
    if(tindakan==='calonkan'&&!bisaCalonkan)return;
    if(tindakan==='mundur'&&!window.confirm('Catat pengunduran diri dari pencalonan KIP?'))return;
    setSibuk(true);setGalat('');
    try{
      const {error}=await db.rpc('simpan_penilaian_kip_pmb',{
        p_jenis:jenis||null,
        p_id:calon.id,p_revisi:calon.revisi,p_nilai:nilai.trim()===''?null:Number(nilai),
        p_jadwal:jadwal?jadwal+':00+07:00':null,p_hasil:hasil,p_catatan:catatan,
        p_prodi:tindakan==='calonkan'?prodi:null,p_mundur:tindakan==='mundur',
      });
      if(error)throw Error(error.message);
      selesai();
    }catch(error){setGalat(error instanceof Error?error.message:'Hasil seleksi belum tersimpan.')}
    finally{setSibuk(false)}
  }
  function kirim(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const tombol=(event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;
    void simpan(tombol?.value==='calonkan'?'calonkan':tombol?.value==='mundur'?'mundur':'hasil');
  }
  return <section className="v2-panel" aria-label="Detail seleksi KIP">
    <h2>{calon.nama}</h2>
    <p>{calon.nomor} · Pencocokan Kementerian <strong>{statusPortal[calon.status_portal]}</strong></p>
    <p>NIK <strong>{calon.nik||'Belum tersedia'}</strong></p>
    {calon.nomor_kip&&<p>No. Pendaftaran KIP {calon.nomor_kip}{calon.desil?' · '+calon.desil:''}</p>}
    {(calon.prodi_1||calon.prodi_2)&&<p>Pilihan di portal KIP · {[calon.prodi_1,calon.prodi_2].filter(Boolean).join(' / ')}</p>}
    {calon.dicalonkan_pada&&calon.prodi_dicalonkan&&<p><strong>{calon.pmb_mundur||calon.mundur_pada?'Mundur':'Dicalonkan'} · {namaProdi(calon.prodi_dicalonkan)}</strong></p>}
    {galat&&<p className="v2-error" role="alert">{galat}</p>}
    <form onSubmit={kirim}>
      <fieldset className="v2-form" disabled={terkunci||sibuk}>
        <legend>TPA dan wawancara</legend>
        <label>Nilai TPA<input type="number" min="0" max="999999.99" step=".01" value={nilai} onChange={e=>setNilai(e.target.value)}/></label>
        <label>Jadwal wawancara (WIB)<input type="datetime-local" value={jadwal} onChange={e=>setJadwal(e.target.value)}/></label>
        <label>Hasil wawancara<select value={hasil} disabled={!!calon.dicalonkan_pada} onChange={e=>setHasil(e.target.value)}>
          {Object.entries(hasilWawancara).map(([kode,nama])=><option key={kode} value={kode}>{nama}</option>)}
        </select></label>
        {!calon.dicalonkan_pada&&<label>Prodi pencalonan<select value={prodi} onChange={e=>setProdi(e.target.value)}>
          <option value="">Pilih prodi</option>
          {Array.from(new Set([calon.kode_prodi,calon.kode_prodi_2])).filter((kode):kode is string=>!!kode)
            .map(kode=><option key={kode} value={kode}>{namaProdi(kode)}</option>)}
        </select></label>}
        <label>Jenis KIP<select value={jenis} onChange={e=>setJenis(e.target.value)}>
          <option value="">Belum ditentukan</option><option value="reguler">Reguler</option><option value="aspirasi">Aspirasi</option>
        </select></label>
        <label>Catatan Admin<textarea value={catatan} rows={3} maxLength={1000} onChange={e=>setCatatan(e.target.value)}/></label>
        <div className="kip-seleksi-actions">
          <button type="submit" value="hasil">Simpan TPA dan wawancara</button>
          {calon.dicalonkan_pada?
            <button type="submit" value="mundur" disabled={catatan.trim().length<3}>Catat mundur</button>:
            <button type="submit" value="calonkan" className="v2-primary" disabled={!bisaCalonkan}>Calonkan</button>}
        </div>
      </fieldset>
    </form>
    {!calon.dicalonkan_pada&&!terkunci&&<p className="v2-note">Pencalonan dibuka setelah data Kementerian cocok, nilai TPA terisi, hasil wawancara Lulus, dan prodi dipilih.</p>}
    {calon.dicalonkan_pada&&<><h3>Berkas Khusus KIP</h3><BerkasTahap3Admin db={db} id={calon.id} kip bisaPeriksa={!terkunci} onChange={()=>{}}/></>}
  </section>;
}

export function SeleksiKipAdmin(){
  const db=useMemo(createPmbClient,[]);
  const [tahun,setTahun]=useState(''),[daftarTahun,setDaftarTahun]=useState<string[]>([]),[prodi,setProdi]=useState<Record<string,string>>({});
  const [cari,setCari]=useState(''),[kata,setKata]=useState(''),[halaman,setHalaman]=useState(0),[versi,setVersi]=useState(0);
  const [calon,setCalon]=useState<Calon[]>([]),[dipilih,setDipilih]=useState(''),[muat,setMuat]=useState(false),[galat,setGalat]=useState('');
  const detail=calon.find(item=>item.id===dipilih);
  useEffect(()=>{
    let hidup=true;
    void Promise.all([
      db.from('konfigurasi_pmb').select('tahun_akademik_mulai,status').order('tahun_akademik_mulai',{ascending:false}),
      db.from('program_studi').select('kode,nama')
    ]).then(([periode,program])=>{
      if(!hidup)return;
      if(periode.error||program.error){setGalat('Tahun akademik atau prodi belum dapat dimuat.');return;}
      const tahunPmb=periode.data??[];
      setDaftarTahun(Array.from(new Set(tahunPmb.map(item=>String(item.tahun_akademik_mulai)))));
      const awal=tahunPmb.find(item=>item.status==='terbit')??tahunPmb[0];
      setTahun(awal?String(awal.tahun_akademik_mulai):'');
      setProdi(Object.fromEntries((program.data??[]).map(item=>[item.kode,item.nama])));
    });
    return()=>{hidup=false};
  },[db]);
  useEffect(()=>{
    if(!tahun)return;
    let hidup=true;
    setMuat(true);setGalat('');
    void Promise.resolve(db.rpc('antrean_kip_pmb',{p_tahun:Number(tahun),p_cari:kata,p_offset:halaman*perHalaman})).then(({data,error})=>{
      if(!hidup)return;
      if(error){setCalon([]);setGalat(error.message);}
      else setCalon(data??[]);
    }).catch(()=>{if(hidup)setGalat('Antrean KIP belum dapat dimuat.');}).finally(()=>{if(hidup)setMuat(false);});
    return()=>{hidup=false};
  },[db,tahun,kata,halaman,versi]);
  const namaProdi=(kode:string)=>prodi[kode]??kode;
  return <main className="v2-main">
    <h1>Seleksi KIP Kuliah</h1>
    {galat&&<p role="alert" className="v2-error">{galat}</p>}
    <section className="v2-panel">
      <div className="v2-toolbar">
        <label>Tahun akademik<select value={tahun} onChange={e=>{setTahun(e.target.value);setHalaman(0);setDipilih('');setCalon([])}}>
          <option value="" disabled>Pilih tahun akademik</option>
          {daftarTahun.map(item=><option key={item} value={item}>{labelTahun(item)}</option>)}
        </select></label>
      </div>
      {tahun&&<ImporKip key={tahun} db={db} tahun={tahun} selesai={()=>setVersi(v=>v+1)}/>}
    </section>
    {tahun&&<section className="v2-panel">
      <h2>Pendaftar KIP</h2>
      <form className="v2-toolbar" onSubmit={e=>{e.preventDefault();setKata(cari.trim());setDipilih('');setHalaman(0);setVersi(v=>v+1)}}>
        <label>Cari calon<input type="search" maxLength={100} placeholder="Nama, NIK, nomor PMB, atau nomor KIP" value={cari} onChange={e=>setCari(e.target.value)}/></label>
        <button type="submit" disabled={muat}>Cari</button>
      </form>
      {muat&&<p role="status">Memuat pendaftar KIP…</p>}
      {!muat&&calon.length===0&&<p>Belum ada pendaftar KIP yang sesuai.</p>}
      {calon.length>0&&<div className="v2-scroll"><table className="portal-responsive-table"><thead><tr>
        <th scope="col">Calon</th><th scope="col">KIP Kementerian</th><th scope="col">TPA</th><th scope="col">Wawancara</th><th scope="col">Pencalonan</th><th scope="col">Tindakan</th>
      </tr></thead><tbody>
        {calon.slice(0,perHalaman).map(item=><tr key={item.id}>
          <th scope="row">{item.nama}<div><small>{item.nomor} · {namaProdi(item.kode_prodi)}</small></div><div><small>NIK {item.nik||'—'}</small></div></th>
          <td data-label="KIP Kementerian">{statusPortal[item.status_portal]}<div><small>Jenis KIP · {item.jenis_kip==='aspirasi'?'Aspirasi':item.jenis_kip==='reguler'?'Reguler':'Belum ditentukan'}</small></div></td>
          <td data-label="TPA">{item.nilai_tpa??'—'}</td>
          <td data-label="Wawancara">{hasilWawancara[item.hasil_wawancara as keyof typeof hasilWawancara]??'—'}</td>
          <td data-label="Pencalonan">{item.pmb_mundur||item.mundur_pada?'Mundur':item.dicalonkan_pada?'Dicalonkan':'Belum dicalonkan'}</td>
          <td className="portal-table-action"><button type="button" aria-label={'Buka seleksi '+item.nama} onClick={()=>setDipilih(item.id)}>Buka detail</button></td>
        </tr>)}
      </tbody></table></div>}
      {(halaman>0||calon.length>perHalaman)&&<div className="v2-toolbar">
        <button type="button" disabled={muat||halaman===0} onClick={()=>{setDipilih('');setHalaman(v=>v-1)}}>Sebelumnya</button>
        <button type="button" disabled={muat||calon.length<=perHalaman} onClick={()=>{setDipilih('');setHalaman(v=>v+1)}}>Berikutnya</button>
      </div>}
    </section>}
    {detail&&<DetailKip key={detail.id+':'+detail.revisi} db={db} calon={detail} namaProdi={namaProdi} selesai={()=>setVersi(v=>v+1)}/>}
  </main>;
}
