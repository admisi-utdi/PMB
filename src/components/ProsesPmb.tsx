'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {Banknote,ClipboardCheck,Clock3,Eye,FileClock,IdCard,ReceiptText} from 'lucide-react';
import {createPmbClient} from '@/lib/supabase';
import {biayaDaftarTerverifikasi,registrasiTerverifikasi} from '@/lib/pembayaran-pmb';
import {labelTarifPenggantiKip,menggunakanProgresKip} from '@/lib/progres-kip';
import {SkeletonLoader} from './SkeletonLoader';
import {kelompokProses,tahapProses,type KelompokProses,type TahapProses} from '@/lib/proses-pmb';
import styles from './ProsesPmb.module.css';

type Calon={id:string;nomor:string;nama:string;telepon:string|null;asal_sekolah:string|null;kode_prodi:string;status:string;dikirim_pada:string|null;mundur_pada:string|null;hasil_pembiayaan:string|null;rincian_biaya:{kelompok?:string;tagihan_pertama?:number;biaya_daftar?:number|null;verifikasi_tarif_kip?:string;persetujuan_subsidi_kip?:string}|null};
type DataAwal={pendaftaran_id:string;email:string|null};
type Tagihan={pendaftaran_id:string;jenis:string;status:string;pembayar:string;nominal:number};
type Nim={pendaftaran_id:string;id_drive:string|null;diaktivasi_pada:string|null;status_nim:string};
type Prodi={kode:string;nama:string};
type Tahap=TahapProses;

function aksiProses(area:'admin'|'operator',calon:Calon,fase:Tahap,nim:Nim|undefined){
 const id=encodeURIComponent(calon.id);
 if(fase==='nim'){
  const rincian=`/${area}/nim?pendaftaran_id=${id}`;
  if(!nim)return {tindakan:'Proses NIM',Ikon:IdCard,rincian};
  if(!nim.id_drive)return {tindakan:'Lanjutkan pembuatan PDF NIM',Ikon:FileClock,rincian};
  return {tindakan:'Pantau aktivasi NIM',Ikon:Clock3,rincian};
 }
 const rincian=`/${area}/pendaftaran?cari=${encodeURIComponent(calon.nomor)}&detail=${id}`;
 if(fase==='pembayaran'){
  if(calon.status==='diterima')return {tindakan:'Lihat detail registrasi',Ikon:ReceiptText,rincian};
  return {tindakan:'Verifikasi biaya daftar',Ikon:Banknote,rincian:`/${area}/tagihan?pendaftaran_id=${id}`};
 }
 if(fase==='pemeriksaan')return {tindakan:'Periksa pendaftaran',Ikon:ClipboardCheck,rincian};
 return {tindakan:'Buka detail',Ikon:Eye,rincian};
}

export function ProsesPmb({area,tahun,awal='semua',namaGelombang,kodeProdi}:{
 area:'admin'|'operator';tahun?:number;awal?:Tahap;namaGelombang?:string;kodeProdi?:string;
}){
 const db=useMemo(()=>createPmbClient(),[]);
 const [versi,setVersi]=useState(0);
 useEffect(()=>{const perbarui=()=>setVersi(v=>v+1);window.addEventListener('pmb:muat-halaman',perbarui);return()=>window.removeEventListener('pmb:muat-halaman',perbarui)},[]);
 const [calon,setCalon]=useState<Calon[]>([]),[tagihan,setTagihan]=useState<Tagihan[]>([]),[nim,setNim]=useState<Nim[]>([]),[prodi,setProdi]=useState<Prodi[]>([]),[dataAwal,setDataAwal]=useState<DataAwal[]>([]);
 const [cari,setCari]=useState(''),[filter,setFilter]=useState<Tahap>(awal),[muat,setMuat]=useState(true),[galat,setGalat]=useState('');
 const [kelompok,setKelompok]=useState<KelompokProses>(kelompokProses(awal));
 function pilihTahap(next:Tahap){setFilter(next);if(next!=='semua')setKelompok(kelompokProses(next))}
 useEffect(()=>{
  let aktif=true;
  async function muatRingkasan(){
   const {data:versiTahun,error:gagalTahun}=tahun
    ?await db.from('konfigurasi_pmb').select('id').eq('tahun_akademik_mulai',tahun)
    :{data:null,error:null};
   if(gagalTahun)throw gagalTahun;
   const daftar:Calon[]=[];
   const kolom='id,nomor,nama,telepon,asal_sekolah,kode_prodi,status,dikirim_pada,mundur_pada,hasil_pembiayaan,rincian_biaya';
   for(let awal=0;aktif;awal+=500){
    const tabel=db.from('pendaftaran');
    // Gelombang yang sama memiliki UUID berbeda pada tiap versi konfigurasi PMB.
    const query=namaGelombang
     ?tabel.select(`${kolom},gelombang_pmb!inner(nama)`).eq('gelombang_pmb.nama',namaGelombang)
     :tabel.select(kolom);
    query.order('dikirim_pada',{ascending:false}).order('id').range(awal,awal+499);
    if(versiTahun){
     if(!versiTahun.length)break;
     query.in('konfigurasi_id',versiTahun.map(k=>k.id));
    }
    if(kodeProdi)query.eq('kode_prodi',kodeProdi);
    const {data,error}=await query;
    if(error)throw error;
    daftar.push(...data);
    if(!tahun||data.length<500)break;
   }
   const pr=await db.from('program_studi').select('kode,nama');
   if(pr.error)throw pr.error;
   const biaya:Tagihan[]=[],nomor:Nim[]=[],awal:DataAwal[]=[];
   for(let i=0;aktif&&i<daftar.length;i+=100){
    const ids=daftar.slice(i,i+100).map(c=>c.id);
    const [t,n,a]=await Promise.all([
     db.from('tagihan').select('pendaftaran_id,jenis,urutan,status,pembayar,nominal').eq('aktif',true)
      .in('jenis',['pendaftaran','kuliah_pertama','ipi']).in('pendaftaran_id',ids),
     db.from('penerbitan_nim_pmb').select('pendaftaran_id,id_drive,diaktivasi_pada,status_nim').in('pendaftaran_id',ids),
     db.from('data_awal_pendaftaran').select('pendaftaran_id,email').in('pendaftaran_id',ids)
    ]);
    if(t.error||n.error||a.error)throw t.error??n.error??a.error;
    biaya.push(...t.data);nomor.push(...n.data);awal.push(...a.data);
   }
   if(!aktif)return;
   setGalat('');setCalon(daftar);setTagihan(biaya);setNim(nomor);setProdi(pr.data);setDataAwal(awal);
  }
  void muatRingkasan().catch(()=>{if(aktif)setGalat('Data proses belum dapat dimuat. Silakan muat ulang.')})
   .finally(()=>{if(aktif)setMuat(false)});
  return()=>{aktif=false};
 },[db,versi,tahun,namaGelombang,kodeProdi]);
 const tagihanPerCalon=new Map<string,Tagihan[]>();
 for(const t of tagihan){
  const milikCalon=tagihanPerCalon.get(t.pendaftaran_id)??[];
  milikCalon.push(t);
  tagihanPerCalon.set(t.pendaftaran_id,milikCalon);
 }
 const biayaDaftarSah=(p:Calon)=>biayaDaftarTerverifikasi(p,tagihanPerCalon.get(p.id)??[]);
 const tagihanDaftar=new Map(tagihan.filter(t=>t.jenis==='pendaftaran').map(t=>[t.pendaftaran_id,t]));
 const registrasiSah=(p:Calon)=>registrasiTerverifikasi(p,tagihanPerCalon.get(p.id)??[]);
 const tagihanAwal=new Map(tagihan.filter(t=>t.jenis==='kuliah_pertama'&&t.pembayar==='calon'&&t.nominal>0).map(t=>[t.pendaftaran_id,t]));
 const nimCalon=new Map(nim.map(n=>[n.pendaftaran_id,n]));
 function tahap(p:Calon):Tahap{return tahapProses(p,nimCalon.get(p.id),biayaDaftarSah(p),registrasiSah(p))}
 const namaProdi=new Map(prodi.map(p=>[p.kode,p.nama]));
 const filterDashboard=new URLSearchParams();
 if(tahun)filterDashboard.set('tahun',String(tahun));
 if(namaGelombang)filterDashboard.set('gelombang',namaGelombang);
 if(kodeProdi)filterDashboard.set('prodi',kodeProdi);
 const emailCalon=new Map(dataAwal.map(a=>[a.pendaftaran_id,a.email]));
 const terlihat=calon.filter(p=>{const teks=`${p.nomor} ${p.nama} ${p.telepon??''} ${emailCalon.get(p.id)??''} ${p.asal_sekolah??''} ${p.kode_prodi} ${namaProdi.get(p.kode_prodi)??''}`.toLocaleLowerCase('id-ID');return (kelompok==='semua'||kelompokProses(tahap(p))===kelompok)&&(filter==='semua'||tahap(p)===filter)&&teks.includes(cari.toLocaleLowerCase('id-ID').trim())});
 const hitung=(jenis:Tahap)=>calon.filter(p=>tahap(p)===jenis).length;
 const label:Tahap[]=['pemeriksaan','pembayaran','nim','selesai','ditolak'];
 const keterangan:Record<Tahap,string>={semua:'Semua',pemeriksaan:'Perlu pemeriksaan',pembayaran:'Menunggu pembayaran',nim:'Penerbitan / aktivasi NIM',selesai:'NIM aktif',ditolak:'Ditolak / mundur'};
 const kelompokLabel:Record<KelompokProses,string>={belum:'Belum selesai',selesai:'Selesai',ditutup:'Ditolak / mundur',semua:'Semua'};
 const statusBayar=(tagihan?:Tagihan)=>tagihan?tagihan.status==='lunas'?'Lunas':'Belum dibayar':'Belum ditagihkan';
 const statusPenerimaan=(p:Calon)=>p.mundur_pada?'Mengundurkan diri':p.status==='diterima'?'Diterima':p.status==='ditolak'?'Ditolak':p.rincian_biaya?.verifikasi_tarif_kip==='menunggu'?'Menunggu verifikasi tarif':p.rincian_biaya?.verifikasi_tarif_kip==='subsidi'?(p.rincian_biaya.persetujuan_subsidi_kip==='setuju'?'Subsidi 500 disetujui calon':p.rincian_biaya.persetujuan_subsidi_kip==='ditolak'?'Subsidi 500 ditolak calon':'Menunggu jawaban Subsidi 500'):p.status==='diperiksa'?'Sedang diperiksa':biayaDaftarSah(p)?'Menunggu pemeriksaan':'Menunggu pembayaran';
 return <main className="v2-main proses-pmb"><h1>Proses PMB</h1><p>Pantau seluruh pendaftaran dan buka tindakan berikutnya dari satu tempat. Keputusan penerimaan, tagihan, serta NIM tetap tercatat pada data calon yang sama.</p>
 {galat&&<p className="v2-error" role="alert">{galat}</p>}{muat?<SkeletonLoader label="Memuat proses pendaftaran"/>:<>
 {tahun&&<p>Tahun akademik {tahun}/{tahun+1}
  {namaGelombang&&<> · <strong>{namaGelombang}</strong></>}
  {kodeProdi&&<> · <strong>{namaProdi.get(kodeProdi)??kodeProdi}</strong></>}
  {' · '}<Link href={'/admin/dashboard?'+filterDashboard.toString()}>Dashboard</Link>
  {' · '}<Link href="/admin/proses">{namaGelombang||kodeProdi?'Hapus filter dashboard':'Hapus filter tahun'}</Link>
 </p>}
 {area==='operator'&&<div className="proses-pmb-ringkas" aria-label="Ringkasan proses">{label.map(x=><button key={x} type="button" className={filter===x?'aktif':''} onClick={()=>pilihTahap(filter===x?'semua':x)}><strong>{hitung(x)}</strong><span>{keterangan[x]}</span></button>)}</div>}
 <section className="v2-panel">
  <div className={styles.groups} role="group" aria-label="Status penyelesaian">{(['belum','selesai','ditutup','semua'] as KelompokProses[]).map(k=><button type="button" key={k} aria-pressed={kelompok===k} onClick={()=>{setKelompok(k);setFilter('semua')}}>{kelompokLabel[k]}<span className={styles.count}>{k==='semua'?calon.length:calon.filter(p=>kelompokProses(tahap(p))===k).length}</span></button>)}</div>
  <p className={styles.hint}>{kelompok==='belum'?'Pendaftar yang masih menunggu pembayaran, pemeriksaan, penerbitan, atau aktivasi NIM.':kelompok==='selesai'?'Proses pendaftaran selesai: NIM sudah diaktifkan calon.':kelompok==='ditutup'?'Pendaftaran ditolak atau mengundurkan diri, dipisahkan dari antrean proses.':'Seluruh pendaftaran, termasuk yang sudah selesai dan ditutup.'}</p>
  <div className="proses-pmb-filter">
   <label>Cari pendaftar<input value={cari} onChange={e=>setCari(e.target.value)} placeholder="Nomor, nama, WA, email, atau prodi"/></label>
   <label>Tahap<select value={filter} onChange={e=>pilihTahap(e.target.value as Tahap)}>{(['semua',...label] as Tahap[]).map(x=><option key={x} value={x}>{keterangan[x]}</option>)}</select></label>
   {area==='admin'&&<Link className="v2-primary proses-pmb-add" href="/admin/pendaftaran/tambah">Tambah pendaftar</Link>}
  </div>
  <div className="v2-scroll"><table className="proses-pmb-table"><thead><tr><th>Nomor</th><th>Nama pendaftar</th><th>WA</th><th>Email</th><th>Asal sekolah</th><th>Program studi</th><th>Pembiayaan</th><th>Status penerimaan</th><th>Biaya pendaftaran</th><th>Biaya registrasi</th><th>NIM</th><th className={styles.aksi}>Aksi</th></tr></thead><tbody>{terlihat.map(p=>{const daftar=tagihanDaftar.get(p.id),registrasi=tagihanAwal.get(p.id),n=nimCalon.get(p.id),fase=tahap(p);
   const kip=menggunakanProgresKip(p);
   const adaTagihanDaftar=tagihanPerCalon.get(p.id)?.some(t=>t.jenis==='pendaftaran'&&t.nominal>0);
   const asalKip=p.rincian_biaya?.kelompok==='kip'||!!labelTarifPenggantiKip(p.rincian_biaya?.verifikasi_tarif_kip);
   const bebasDaftar=asalKip&&p.rincian_biaya?.biaya_daftar===0&&!adaTagihanDaftar;
   const {tindakan,rincian,Ikon}=aksiProses(area,p,fase,n);
   const detail=`/${area}/pendaftaran?cari=${encodeURIComponent(p.nomor)}&detail=${encodeURIComponent(p.id)}`;
   return <tr key={p.id} className="proses-pmb-row" tabIndex={0} role="link" aria-label={`${tindakan} ${p.nama}`} onClick={()=>window.location.assign(rincian)} onKeyDown={e=>{if(e.key==='Enter')window.location.assign(rincian)}}><th data-label="No. daftar">{p.nomor}</th><td data-label="Nama pendaftar" onClick={e=>{e.stopPropagation();window.location.assign(detail)}}><Link className={styles.detail} href={detail} title={'Buka detail pendaftaran '+p.nama} onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>{p.nama}</Link></td><td data-label="WA">{p.telepon||'—'}</td><td data-label="Email">{emailCalon.get(p.id)||'—'}</td><td data-label="Asal sekolah">{p.asal_sekolah||'—'}</td><td data-label="Program studi">{namaProdi.get(p.kode_prodi)??p.kode_prodi}</td><td data-label="Pembiayaan">{kip?'KIP':'Non-KIP'}</td><td data-label="Status penerimaan">{statusPenerimaan(p)}</td><td data-label="Biaya pendaftaran">{bebasDaftar?'Tidak Ditagih':statusBayar(daftar)}</td><td data-label="Biaya registrasi">{kip&&p.hasil_pembiayaan==='lolos'&&tagihanPerCalon.get(p.id)?.some(t=>t.jenis==='kuliah_pertama'&&t.nominal===0&&t.status==='lunas'&&t.pembayar==='program')?'Lunas · KIP':p.status==='diterima'?(registrasiSah(p)?'Lunas':p.hasil_pembiayaan==='menunggu'?'Menunggu keputusan pembiayaan':registrasi||tagihanPerCalon.get(p.id)?.some(t=>t.jenis==='ipi')?'Belum lunas':'Belum ditagihkan'):'Belum ditagihkan'}</td><td data-label="NIM">{n?.status_nim==='dilepas'?'Dilepas':fase==='selesai'?<span className={styles.finished}>Aktif · Selesai</span>:n?.id_drive?'Menunggu aktivasi':n?'PDF tertunda':'Belum terbit'}</td><td data-label={tindakan} className={styles.aksi}><Link className={styles.lihat} href={rincian} aria-label={tindakan+' · '+p.nama} title={tindakan} onClick={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}><Ikon size={18} aria-hidden="true"/></Link></td></tr>})}</tbody></table></div>{!terlihat.length&&<p>Tidak ada pendaftar pada pilihan ini.</p>}<small>{namaGelombang||kodeProdi?'Ringkasan mengikuti filter yang dipilih di Dashboard.':tahun?'Ringkasan mencakup semua pendaftaran pada tahun akademik ini.':'Ringkasan mencakup hingga 500 pendaftaran terbaru.'}</small></section></>}</main>;
}
