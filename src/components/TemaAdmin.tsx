'use client';

import {useEffect,useMemo,useState,type FormEvent} from 'react';
import {useToast} from './Toast';
import {useOrbitBusy} from '@/components/OrbitDot';
import {createPmbClient} from '@/lib/supabase';
import {DEFAULT_THEME,THEMES,type ThemeId} from '../../config/themes';

type Pilihan=ThemeId|'otomatis';
type Jadwal={tema:ThemeId;mulai:string;selesai:string;tahunan:boolean};
type Pengaturan={tema:Pilihan;jadwal:Jadwal[];diubah_pada:string};
const kolom='tema,jadwal,diubah_pada';
const kosong:Jadwal={tema:'ramadan',mulai:'',selesai:'',tahunan:false};
const namaTema=(id:ThemeId)=>THEMES.find(tema=>tema.id===id)?.label??id;

function tanggalValid(value:string,tahunan:boolean){
 const iso=tahunan?'2000-'+value:value;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(iso)||iso.startsWith('0000'))return false;
 const tanggal=new Date(iso+'T00:00:00Z');
 return Number.isFinite(tanggal.getTime())&&tanggal.toISOString().slice(0,10)===iso;
}

function tanggalTampil(value:string,tahunan:boolean){
 const iso=tahunan?'2000-'+value:value;
 return new Intl.DateTimeFormat('id-ID',{
  day:'numeric',month:'long',timeZone:'UTC',...(tahunan?{}:{year:'numeric'}),
 }).format(new Date(iso+'T00:00:00Z'));
}

export function TemaAdmin(){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]);
 const [pengaturan,setPengaturan]=useState<Pengaturan|null>(null);
 const [tema,setTema]=useState<Pilihan>(DEFAULT_THEME);
 const [temaOtomatis,setTemaOtomatis]=useState<ThemeId>(DEFAULT_THEME);
 const [jadwal,setJadwal]=useState<Jadwal[]>([]);
 const [isian,setIsian]=useState<Jadwal>(kosong);
 const [indeks,setIndeks]=useState<number|null>(null);
 const [muat,setMuat]=useState(true);
 const [simpan,setSimpan]=useOrbitBusy('Menyimpan pengaturan tema…');
 const [pesan,setPesan]=useState('');
 const [galat,setGalat]=useState('');

 const contoh=tema==='otomatis'?temaOtomatis:tema;
 const temaBerubah=!!pengaturan&&tema!==pengaturan.tema;
 const jadwalBerubah=!!pengaturan&&JSON.stringify(jadwal)!==JSON.stringify(pengaturan.jadwal);

 useEffect(()=>{
  let aktif=true;
  void Promise.all([
   db.from('tema_landing').select(kolom).eq('id',1).single(),
   db.rpc('tema_tampilan_pmb'),
  ]).then(([row,resolver])=>{
   if(!aktif)return;
   if(row.error||resolver.error){setGalat('Pengaturan tema belum dapat dimuat. Muat ulang halaman.');return}
   const data=row.data as Pengaturan;
   setPengaturan(data);
   setTema(data.tema);
   setJadwal(data.jadwal);
   setTemaOtomatis(resolver.data?.otomatis??DEFAULT_THEME);
  }).catch(()=>{if(aktif)setGalat('Pengaturan tema belum dapat dimuat. Muat ulang halaman.')})
   .finally(()=>{if(aktif)setMuat(false)});
  return()=>{aktif=false};
 },[db]);

 function resetIsian(){
  setIsian(kosong);
  setIndeks(null);
 }

 function masukkanJadwal(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  setGalat('');
  setPesan('');
  const item={...isian,mulai:isian.mulai.trim(),selesai:isian.selesai.trim()};
  if(!tanggalValid(item.mulai,item.tahunan)||!tanggalValid(item.selesai,item.tahunan)){
   setGalat(item.tahunan?'Masukkan tanggal tahunan dengan format BB-HH yang valid, misalnya 12-15.':'Masukkan tanggal mulai dan selesai yang valid.');
   return;
  }
  if(!item.tahunan&&item.mulai>item.selesai){setGalat('Tanggal selesai harus sama dengan atau sesudah tanggal mulai.');return}
  if(indeks===null&&jadwal.length>=50){setGalat('Jumlah jadwal maksimal 50.');return}
  setJadwal(before=>indeks===null?[item,...before]:before.map((row,i)=>i===indeks?item:row));
  resetIsian();
  setPesan('Perubahan ditambahkan ke daftar. Pilih Simpan jadwal untuk menerapkannya.');
 }

 async function simpanPengaturan(perubahan:{tema:Pilihan}|{jadwal:Jadwal[]}){
  if(!pengaturan)return;
  setSimpan(true);
  setGalat('');
  setPesan('');
  try{
   const {data:{user}}=await db.auth.getUser();
   if(!user)throw Error('Sesi admin berakhir. Masuk kembali.');
   const {data,error}=await db.from('tema_landing').update({
    ...perubahan,diubah_pada:new Date().toISOString(),diubah_oleh:user.id,
   }).eq('id',1).eq('diubah_pada',pengaturan.diubah_pada).select(kolom).maybeSingle();
   if(error)throw Error(error.message);
   if(!data)throw Error('Pengaturan berubah sejak halaman dibuka. Muat ulang sebelum menyimpan kembali.');
   setPengaturan(data as Pengaturan);
   if('jadwal' in perubahan){
    setJadwal((data as Pengaturan).jadwal);
    setPesan('Jadwal tema tersimpan. Jadwal digunakan saat Tema aktif diatur ke Otomatis sesuai tanggal.');
    const hasil=await db.rpc('tema_tampilan_pmb');
    if(!hasil.error)setTemaOtomatis(hasil.data?.otomatis??DEFAULT_THEME);
    toast('sukses','Jadwal tema berhasil diperbarui.');
   }else{
    setTema((data as Pengaturan).tema);
    toast('sukses','Tema aktif tersimpan.');
   }
  }catch(error){
   setGalat(error instanceof Error?error.message:'Pengaturan belum dapat disimpan.');
   toast('galat','Periksa kembali pengaturan tema.');
  }
  finally{setSimpan(false)}
 }

 return <main className="v2-main">
  <h1>Tema tampilan PMB</h1>
  {muat?<p>Memuat pengaturan tema…</p>:pengaturan&&<>
   <section className="v2-panel">
    <h2>Tema aktif</h2>
    <p>Pilih tema tetap atau ikuti jadwal otomatis untuk halaman publik dan portal PMB.</p>
    <div className="v2-form"><label htmlFor="tema-publik">Pilihan tema<select id="tema-publik" value={tema} disabled={simpan}
     onChange={event=>{setTema(event.target.value as Pilihan);setPesan('');setGalat('')}}>
     <option value="otomatis">Otomatis sesuai tanggal</option>
     {THEMES.map(item=><option value={item.id} key={item.id}>{item.label}</option>)}
    </select></label></div>
    <p>{tema==='otomatis'?`Tema menurut jadwal tersimpan hari ini: ${namaTema(contoh)}.`:THEMES.find(t=>t.id===tema)?.description}</p>
    <div className="tema-preview" data-theme={contoh} data-mode="light" aria-label={`Sampel tema ${namaTema(contoh)}`}>
     <div className="tema-preview-head"><span>PMB UTDI</span><span>Contoh navigasi</span></div>
     <div className="tema-preview-body"><small>PENERIMAAN MAHASISWA BARU</small><h2>Pahami pilihanmu.<br/>Simulasikan dulu.</h2>
      <p>Lihat jalur, biaya, dan cara daftar sesuai rencanamu.</p>
      <div className="tema-preview-actions"><span className="tema-preview-button">Cek Jalur Saya</span><span className="tema-preview-outline">Informasi PMB</span></div>
      <div className="tema-preview-card"><strong>Contoh kartu informasi</strong><p>Warna judul, tombol, latar, dan garis mengikuti tema yang dipilih.</p></div>
     </div>
    </div>
    <div className="v2-toolbar">
     <a href={`/?theme=${contoh}`} target="_blank" rel="noopener noreferrer">Buka halaman penuh ↗</a>
     <button className="v2-primary" disabled={simpan||!temaBerubah} onClick={()=>void simpanPengaturan({tema})}>Terapkan tema</button>
     <button type="button" disabled={simpan||!temaBerubah} onClick={()=>{setTema(pengaturan.tema);setPesan('');setGalat('')}}>Batal</button>
    </div>
   </section>
   <section className="v2-panel tema-jadwal">
    <h2>Jadwal tema otomatis</h2>
    <p>Tanggal mulai dan selesai dihitung inklusif dalam WIB. Jadwal bertanggal tertentu didahulukan dari jadwal tahunan. Jika tipe jadwal sama dan bertumpuk, entri teratas berlaku. Di luar jadwal, situs memakai tema UTDI.</p>
    {jadwal.length>0?<ul className="tema-jadwal-list">
     {jadwal.map((item,i)=><li key={i}>
      <div><strong>{namaTema(item.tema)}</strong><p>{tanggalTampil(item.mulai,item.tahunan)} – {tanggalTampil(item.selesai,item.tahunan)}{item.tahunan?' · Setiap tahun':''}</p></div>
      <div className="tema-jadwal-actions">
       <button type="button" disabled={simpan} onClick={()=>{setIsian({...item});setIndeks(i);setGalat('');setPesan('')}}>Ubah</button>
       <button className="v2-danger" type="button" disabled={simpan} onClick={()=>{setJadwal(jadwal.filter((_,n)=>n!==i));resetIsian();setGalat('');setPesan('Perubahan belum disimpan.')}}>Hapus dari daftar</button>
      </div>
     </li>)}
    </ul>:<p>Belum ada jadwal.</p>}
    <form className="v2-form tema-jadwal-form" onSubmit={masukkanJadwal}>
     <label>Tema untuk jadwal<select value={isian.tema} onChange={e=>setIsian({...isian,tema:e.target.value as ThemeId})} disabled={simpan}>
      {THEMES.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
     </select></label>
     <label>Jenis jadwal<select value={isian.tahunan?'tahunan':'tanggal'} disabled={simpan}
      onChange={e=>setIsian({...isian,tahunan:e.target.value==='tahunan',mulai:'',selesai:''})}>
      <option value="tanggal">Tanggal tertentu</option><option value="tahunan">Berulang setiap tahun</option>
     </select></label>
     {(['mulai','selesai'] as const).map(kunci=><label key={kunci}>{kunci==='mulai'?'Tanggal mulai':'Tanggal selesai'}
      <input type={isian.tahunan?'text':'date'} placeholder={isian.tahunan?'BB-HH':undefined} value={isian[kunci]}
       onChange={e=>setIsian({...isian,[kunci]:e.target.value})} required disabled={simpan}/>
     </label>)}
     {isian.tahunan&&<p className="tema-jadwal-hint">Format bulan-hari (BB-HH), misalnya 12-15 untuk 15 Desember. Tanggal selesai 01-07 berarti sampai 7 Januari berikutnya.</p>}
     <div className="v2-toolbar tema-jadwal-form-actions">
      <button type="submit" disabled={simpan}>{indeks===null?'Tambahkan ke daftar':'Perbarui di daftar'}</button>
      {indeks!==null&&<button type="button" onClick={resetIsian}>Batal edit</button>}
     </div>
    </form>
    <div className="v2-toolbar">
     <button type="button" className="v2-primary" disabled={simpan||!jadwalBerubah||indeks!==null||!!isian.mulai||!!isian.selesai} onClick={()=>void simpanPengaturan({jadwal})}>Simpan jadwal</button>
     <button type="button" disabled={simpan||!jadwalBerubah} onClick={()=>{setJadwal(pengaturan.jadwal);resetIsian();setPesan('');setGalat('')}}>Batalkan perubahan jadwal</button>
    </div>
    {(indeks!==null||isian.mulai||isian.selesai)&&<p>Masukkan isian ke daftar sebelum menyimpan jadwal.</p>}
   </section>
  </>}
  {galat&&<p className="v2-error" role="alert">{galat}</p>}
  {pesan&&<p className="v2-success" role="status">{pesan}</p>}
 </main>;
}
