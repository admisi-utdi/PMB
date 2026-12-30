'use client';
import {registrasiTerverifikasi} from '@/lib/pembayaran-pmb';
import {labelTarifPenggantiKip} from '@/lib/progres-kip';
import {PasFotoCalon} from './PasFotoCalon';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {createPmbClient} from '@/lib/supabase';
import {useAkunPortal} from './PortalShell';
import {SkeletonLoader} from './SkeletonLoader';
import {PanduanKipCalon,TombolGrupKip} from './PanduanKipCalon';
import stylesKip from './PanduanKip.module.css';
import type {PanduanKip} from '@/lib/panduan-kip';
import {agendaKip,JadwalKipCalon,useStatusSeleksiKip} from './JadwalKipCalon';
import {usePembaruanCalon} from './usePembaruanCalon';
import {kabarkanPerkembanganCalon} from '@/lib/perkembangan-calon';
import {SuratPenerimaanButton} from './SuratPenerimaanButton';
import type {BerkasTahap3} from '@/lib/berkas-calon';
import {FilePenLine,Upload} from 'lucide-react';

type Pendaftaran={id:string;nomor:string;nama:string;kode_prodi:string;status:string;hasil_pembiayaan:string;mundur_pada:string|null;rincian_biaya:{tagihan_pertama?:number;biaya_daftar?:number;biaya_berkala?:number;kelompok?:string;verifikasi_tarif_kip?:string}|null};
type Tagihan={jenis:string;nominal:number;status:string;pembayar:string};
type Ringkasan={pendaftaran:Pendaftaran|null;prodi:string;biayaDaftar:number;biayaDaftarLunas:boolean;tagihanLunas:boolean;suratTersedia:boolean;nimTerbit:boolean;nimSudahDiterbitkan:boolean;nimAktif:boolean;nomorNim:string|null;perbaikan?:Pick<BerkasTahap3,'jenis'|'nama'|'catatan'|'revisi'>[];galatBerkas?:boolean};
const uang=(nilai:number)=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(nilai);

export function DashboardCalon(){
 const akun=useAkunPortal();
 return <BerandaCalon key={akun?.id} akun={akun}/>;
}

function BerandaCalon({akun}:{akun:ReturnType<typeof useAkunPortal>}){
 const db=useMemo(()=>createPmbClient(),[]);
 const [panduan,setPanduan]=useState<PanduanKip|null>(null);
 const [galatKip,setGalatKip]=useState(false);
 const [ringkasan,setRingkasan]=useState<Ringkasan|null>(null),[muat,setMuat]=useState(true),[galat,setGalat]=useState(''),[statusBaru,setStatusBaru]=useState(false);
 const refresh=usePembaruanCalon();
 useEffect(()=>{if(!akun?.id)return;let hidup=true;setGalat('');void (async()=>{
  const {data:p,error}=await db.from('pendaftaran').select('id,nomor,nama,kode_prodi,status,hasil_pembiayaan,mundur_pada,rincian_biaya').eq('pengguna_id',akun.id).order('dikirim_pada',{ascending:false}).limit(1);
  if(error)throw error;
  const calon=(p?.[0]??null) as Pendaftaran|null;
  if(!calon){if(hidup)setRingkasan({pendaftaran:null,prodi:'',biayaDaftar:0,biayaDaftarLunas:false,tagihanLunas:false,suratTersedia:false,nimTerbit:false,nimSudahDiterbitkan:false,nimAktif:false,nomorNim:null});return}
  const perluPanduan=calon.rincian_biaya?.kelompok==='kip'&&calon.hasil_pembiayaan==='menunggu'&&
   !calon.mundur_pada&&calon.status!=='ditolak'&&calon.rincian_biaya.verifikasi_tarif_kip!=='menunggu';
  const [prodi,tagihan,surat,nim,identitasNim,berkasTahap3,kip]=await Promise.all([
   db.from('program_studi').select('nama,jenjang').eq('kode',calon.kode_prodi).maybeSingle(),
   db.from('tagihan').select('jenis,urutan,nominal,status,pembayar').eq('pendaftaran_id',calon.id).in('jenis',['pendaftaran','kuliah_pertama','ipi']),
   db.from('surat_penerimaan_pmb').select('id_drive').eq('pendaftaran_id',calon.id).maybeSingle(),
   db.rpc('status_nim_pmb',{p_pendaftaran:calon.id}),
   db.from('penerbitan_nim_pmb').select('nim').eq('pendaftaran_id',calon.id).eq('status_nim','berlaku').not('diaktivasi_pada','is',null).maybeSingle(),
   calon.status==='diterima'&&!calon.mundur_pada
    ?db.rpc('berkas_tahap3_pmb',{p_id:calon.id}).select('jenis,nama,status,catatan,revisi').eq('status','perbaiki'):null,
   perluPanduan?db.rpc('panduan_kip_calon_pmb',{p_id:calon.id}):null
  ]);
  if(hidup){setPanduan(kip?.data??null);setGalatKip(!!kip?.error)}
  if(prodi.error||tagihan.error||surat.error||nim.error)throw prodi.error??tagihan.error??surat.error??nim.error;
  const semua=(tagihan.data??[]) as Tagihan[],daftar=semua.filter(t=>t.jenis==='pendaftaran'&&t.nominal>0);
  const biayaDaftar=daftar.reduce((jumlah,t)=>jumlah+t.nominal,0)||Number(calon.rincian_biaya?.biaya_daftar??0);
  if(hidup)setRingkasan({pendaftaran:calon,prodi:prodi.data?`${prodi.data.jenjang} ${prodi.data.nama}`:calon.kode_prodi,biayaDaftar,
   perbaikan:Array.isArray(berkasTahap3?.data)?berkasTahap3.data.filter(b=>b.status==='perbaiki'):[],galatBerkas:!!berkasTahap3?.error,
   biayaDaftarLunas:biayaDaftar===0||daftar.length>0&&daftar.every(t=>t.status==='lunas'),
   tagihanLunas:calon.status==='diterima'&&registrasiTerverifikasi(calon,semua),
   suratTersedia:calon.status==='diterima'&&!!surat.data?.id_drive,
   nimTerbit:!!nim.data?.[0]?.ada_pdf,nimSudahDiterbitkan:!!nim.data?.[0]?.terbit,nimAktif:!!nim.data?.[0]?.aktif,nomorNim:nim.data?.[0]?.aktif?identitasNim.data?.nim??null:null});
 })().catch(e=>{if(hidup)setGalat(e instanceof Error?e.message:'Ringkasan belum dapat dibaca.')}).finally(()=>{if(hidup)setMuat(false)});return()=>{hidup=false}},[akun?.id,db,refresh]);
 const p=ringkasan?.pendaftaran;
 const kipMenunggu=p?.hasil_pembiayaan==='menunggu'&&p.rincian_biaya?.kelompok==='kip';
 const penerimaKip=p?.hasil_pembiayaan==='lolos'&&p.rincian_biaya?.kelompok==='kip'&&p.rincian_biaya.tagihan_pertama===0&&!p.mundur_pada&&p.status!=='ditolak';
 const verifikasiKip=kipMenunggu&&p?.rincian_biaya?.verifikasi_tarif_kip==='menunggu';
 const tarifPengganti=labelTarifPenggantiKip(p?.rincian_biaya?.verifikasi_tarif_kip,p?.rincian_biaya?.biaya_berkala);
 const {seleksi,galat:galatJadwal}=useStatusSeleksiKip(db,kipMenunggu&&!verifikasiKip&&!p?.mundur_pada&&p?.status!=='ditolak'&&!panduan?.dicalonkan);
 const seleksiAktif=seleksi?.id===p?.id?seleksi:null;
 const mundurKip=!!seleksiAktif?.mundur;
 const panduanAktif=kipMenunggu&&!verifikasiKip&&!mundurKip&&panduan?.id===p?.id?panduan:null;
 const agenda=agendaKip(seleksiAktif);
 const koreksi=panduanAktif?.dicalonkan?panduanAktif.syarat.filter(b=>b.status==='perbaiki'):[];
 const perbaikan=koreksi.length?koreksi:ringkasan?.perbaikan??[];
 const urlPerbaikan=koreksi.length?'/calon/pendaftaran#':'/calon/registrasi#tahap3-';
 const revisiPerbaikan=perbaikan.map(b=>b.revisi??b.jenis).join('|');
 const kunciPemberitahuan=p ? 'pmb-status-dilihat-'+p.id : null;
 const statusPemberitahuan=p&&ringkasan ? [
  p.status,p.kode_prodi,p.hasil_pembiayaan,verifikasiKip,ringkasan.biayaDaftarLunas,ringkasan.suratTersedia,
  ringkasan.tagihanLunas,ringkasan.nimTerbit,ringkasan.nimAktif,!!p.mundur_pada,
  ...(mundurKip?['mundur_kip']:[]),...(tarifPengganti?[tarifPengganti]:[]),
  ...(panduanAktif?[panduanAktif.dicalonkan,!!panduanAktif.tautan]:[]),
  ...agenda.map(a=>a.nama+a.waktu)
 ].join(':') : null;
 useEffect(()=>{
  if(!kunciPemberitahuan||!statusPemberitahuan)return;
  // Penyelesaian satu koreksi tidak membuat koreksi lain yang sudah dibaca menjadi baru.
  const [statusLama,...dibaca]=(localStorage.getItem(kunciPemberitahuan)??'').split('|');
  setStatusBaru(statusLama!==statusPemberitahuan||revisiPerbaikan.split('|').some(r=>r&&!dibaca.includes(r)));
 },[kunciPemberitahuan,statusPemberitahuan,revisiPerbaikan]);
 function bacaPemberitahuan(){
  if(!kunciPemberitahuan||!statusPemberitahuan)return;
  localStorage.setItem(kunciPemberitahuan,statusPemberitahuan+'|'+revisiPerbaikan);
  setStatusBaru(false);
 }
 const perluLunasiSelisih=!!ringkasan?.nimSudahDiterbitkan&&!ringkasan.nimAktif&&!ringkasan.tagihanLunas;
 const diterimaKip=penerimaKip&&p.status==='diterima';
 const tampilKip=penerimaKip&&!ringkasan?.nimAktif&&!ringkasan?.nimTerbit&&!perluLunasiSelisih&&
   (diterimaKip?ringkasan?.tagihanLunas:ringkasan?.biayaDaftarLunas);
 const berikutnyaKip=diterimaKip?'Silakan menunggu penerbitan Nomor Induk Mahasiswa (NIM) oleh Admisi UTDI.':
   'Silakan menunggu keputusan penerimaan resmi dari Admisi UTDI.';
 const arahan=!p?{judul:akun?.nama?.trim()?`Selamat datang, ${akun.nama.trim()}!`:'Selamat datang!',isi:'Akun PMB Anda sudah siap. Mulai perjalanan kuliah di Universitas Teknologi Digital Indonesia (UTDI) dengan memilih jalur masuk dan program studi, lalu lengkapi data pribadi serta dokumen persyaratan.',url:'/calon/pendaftaran',aksi:'Mulai pendaftaran'}:
  p.mundur_pada?{judul:'Pendaftaran telah ditutup',isi:'Pengunduran diri telah dicatat oleh Admisi. Hubungi Admisi jika ada pertanyaan.',url:'/calon/pendaftaran',aksi:'Lihat pendaftaran'}:
  p.status==='ditolak'?{judul:'Pendaftaran belum diterima',isi:'Buka pendaftaran untuk membaca keputusan dan arahan Admisi.',url:'/calon/pendaftaran',aksi:'Lihat pendaftaran'}:
  mundurKip?{judul:'Pengunduran diri dari KIP tercatat',isi:'Seleksi KIP Anda telah ditutup. Hubungi Admisi untuk menanyakan kelanjutan pendaftaran PMB.',url:'/calon/pendaftaran',aksi:'Lihat pendaftaran'}:
  ringkasan?.nimAktif?{judul:'NIM sudah aktif',isi:'Selamat bergabung di UTDI! Nomor dan bukti registrasi dapat dibuka dari akun ini.',url:'/calon/nim',aksi:'Lihat bukti NIM'}:
  perluLunasiSelisih?{judul:'Selesaikan sisa tagihan registrasi',isi:'NIM sudah diterbitkan. Setelah Keuangan mengonfirmasi pelunasan, lanjutkan aktivasi NIM.',url:'/calon/tagihan',aksi:'Lihat sisa tagihan'}:
  ringkasan?.nimTerbit?{judul:'NIM sudah diterbitkan',isi:'Selamat bergabung di UTDI! Lengkapi data keluarga dan pendidikan. Data ini diperlukan untuk mengaktifkan NIM dan membuka bukti PDF.',url:'/calon/registrasi',aksi:'Lengkapi'}:
  tampilKip?{judul:`Selamat, ${p.nama}!`,isi:`${diterimaKip?'Anda dinyatakan diterima di':'Anda ditetapkan sebagai penerima KIP Kuliah di'} ${ringkasan?.prodi}. Biaya registrasi Anda ditanggung sepenuhnya oleh KIP Kuliah. ${berikutnyaKip}`,url:'/calon/pendaftaran',aksi:'Lihat pendaftaran'}:
  ringkasan?.tagihanLunas?{judul:'Pembayaran terkonfirmasi',isi:'Petugas akan menerbitkan NIM. Pantau halaman ini untuk langkah berikutnya.',url:'/calon/registrasi',aksi:'Lihat registrasi'}:
  verifikasiKip?{judul:'Menunggu verifikasi tarif',isi:'Anda tidak lolos seleksi KIP. Admisi sedang memeriksa tarif yang berlaku. Anda tidak perlu mengunggah berkas KIP lagi.',url:'/calon/tagihan',aksi:'Lihat pembiayaan'}:
  tarifPengganti&&p.status!=='diterima'?{judul:'Tarif kuliah sudah ditetapkan',isi:'Anda tidak lolos seleksi KIP. Admisi menetapkan tarif '+tarifPengganti+' untuk Anda. Tunggu keputusan penerimaan PMB.',url:'/calon/biaya',aksi:'Lihat rincian pembiayaan'}:
  koreksi.length?{judul:'Perbaiki berkas KIP',isi:'Unggah PDF pengganti sesuai catatan Admisi pada Pemberitahuan. Berkas yang sudah sesuai tidak perlu dikirim ulang.',url:urlPerbaikan+koreksi[0].jenis,aksi:'Perbaiki berkas'}:
  panduanAktif?.dicalonkan?{judul:'Anda sudah dicalonkan',isi:'Periksa kelengkapan berkas KIP dan pantau hasil pemeriksaan Admisi.',url:'/calon/pendaftaran#berkas-kip',aksi:'Lihat berkas KIP'}:
  agenda.length?{judul:agenda.some(a=>a.ulang)?'Jadwal seleksi KIP diperbarui':'Jadwal seleksi KIP tersedia',isi:'Periksa tanggal dan jam '+agenda.map(a=>a.nama==='TPA'?a.nama:'wawancara').join(' dan ')+' di bawah ini. Semua jadwal menggunakan Waktu Indonesia Barat (WIB).',url:'/calon/pendaftaran#seleksi-kip',aksi:'Lihat seleksi KIP'}:
  kipMenunggu?{judul:'Pendaftaran KIP sudah tercatat',isi:'Pantau jadwal TPA dan wawancara di akun PMB. Pastikan Anda juga terdaftar di portal KIP Kuliah Kementerian.',url:'/calon/pendaftaran#seleksi-kip',aksi:'Lihat seleksi KIP'}:
  p.status==='diterima'&&!ringkasan?.suratTersedia?{judul:`Selamat, ${p.nama}!`,isi:`Anda dinyatakan diterima di Universitas Teknologi Digital Indonesia pada program studi ${ringkasan?.prodi}. Surat penerimaan sedang disiapkan oleh Admisi.`,url:'/calon/pendaftaran',aksi:'Lihat pendaftaran'}:
  p.status==='diterima'?{judul:`Selamat, ${p.nama}!`,isi:`Anda dinyatakan diterima di Universitas Teknologi Digital Indonesia pada program studi ${ringkasan?.prodi}. Surat penerimaan Anda sudah tersedia.\n\nSilakan lanjutkan registrasi dengan memeriksa tagihan dan mengikuti petunjuk pembayaran dari Keuangan UTDI.`,url:'/calon/tagihan',aksi:'Lihat tagihan registrasi'}:
  !ringkasan?.biayaDaftarLunas?{judul:`Halo, ${p.nama}!`,isi:`Terima kasih telah memilih Universitas Teknologi Digital Indonesia untuk melanjutkan pendidikan. Pendaftaran Anda pada program studi ${ringkasan?.prodi} sudah kami terima.\n\nLangkah berikutnya, silakan bayar biaya pendaftaran ${uang(ringkasan?.biayaDaftar??0)}. Setelah pembayaran dikonfirmasi oleh Keuangan UTDI, tim Admisi akan memeriksa berkas Anda.`,url:'/calon/tagihan',aksi:'Lihat cara pembayaran'}:
  {judul:'Menunggu pemeriksaan Admisi',isi:`Biaya pendaftaran ${uang(ringkasan?.biayaDaftar??0)} sudah dikonfirmasi oleh Keuangan UTDI. Tim Admisi akan memeriksa berkas Anda untuk program studi ${ringkasan?.prodi}.`,url:'/calon/pendaftaran',aksi:'Lihat pendaftaran'};
 const isiArahan=arahan.isi.replace(/^Selamat bergabung di UTDI! /,'');
 const isiTampil=isiArahan.startsWith('Anda dinyatakan diterima')?<>{'Anda dinyatakan '}<strong>diterima</strong>{isiArahan.slice('Anda dinyatakan diterima'.length)}</>:isiArahan;
 const selesai=!!p&&!p.mundur_pada&&p.status==='diterima';
 const nimAktif=selesai&&!!ringkasan?.nimAktif;
 const nimTerbit=selesai&&!!ringkasan?.nimTerbit;
 const perluAktivasi=nimTerbit&&!nimAktif&&!perluLunasiSelisih;
 const registrasiLunas=selesai&&!!ringkasan?.tagihanLunas;
 const tahap=nimAktif?'NIM aktif':perluLunasiSelisih?'Menunggu pelunasan registrasi':nimTerbit?'NIM terbit · menunggu aktivasi':
  tampilKip?(diterimaKip?'Diterima di PMB':'KIP ditetapkan'):registrasiLunas?'Registrasi lunas':
  p?.mundur_pada?'Mengundurkan diri':p?.status==='ditolak'?'Tidak diterima':mundurKip?'Mundur dari KIP':verifikasiKip?'KIP tidak lolos':
  tarifPengganti&&!selesai?'Menunggu penerimaan PMB':
  koreksi.length?'Perbaikan berkas KIP':panduanAktif?.dicalonkan?'Dicalonkan':kipMenunggu?'Menunggu seleksi KIP':
  selesai?'Diterima':p?'Pendaftaran terkirim':'Mulai pendaftaran';
 return <main className="v2-main calon-dashboard">
  <div className="calon-dashboard-title"><h1>Beranda calon</h1></div>
  {galat&&<p className="v2-error" role="alert">{galat} <button type="button" onClick={kabarkanPerkembanganCalon}>Coba lagi</button></p>}
  {muat?<SkeletonLoader label="Memuat perkembangan pendaftaran"/>:ringkasan&&<>
   {p&&<div className="calon-notification-bar" data-perbaikan={perbaikan.length>0||undefined}>
   <details className="calon-notification" onToggle={event=>{if(event.currentTarget.open)bacaPemberitahuan()}}>
    <summary aria-label={statusBaru?'Pemberitahuan baru':'Pemberitahuan perkembangan pendaftaran'}>
     <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
     Pemberitahuan {statusBaru&&<span className="calon-stage-badge">Baru</span>}
    </summary>
    <p><strong>{arahan.judul}</strong> · {isiTampil}</p>
    <Link href={arahan.url}>{arahan.aksi}</Link>
   </details>
   {ringkasan.galatBerkas&&<p className="v2-error" role="alert">Status berkas registrasi belum dapat dimuat. <button type="button" onClick={kabarkanPerkembanganCalon}>Coba lagi</button></p>}
   {perbaikan.length>0&&<section className="calon-perbaikan" aria-live="polite" aria-labelledby="judul-perbaikan">
    <h2 id="judul-perbaikan"><FilePenLine aria-hidden size={18}/>{perbaikan.length} berkas {koreksi.length?'KIP':'Tahap 3'} perlu diperbaiki</h2>
    {nimAktif&&<p>NIM Anda tetap aktif. Unggah ulang hanya berkas yang diminta Admisi.</p>}
    <ul>{perbaikan.map(b=><li key={b.jenis}>
     <div><strong>{b.nama}</strong>{b.catatan&&<p>Catatan Admisi · {b.catatan}</p>}</div>
     <Link className="v2-primary" href={urlPerbaikan+b.jenis} onClick={bacaPemberitahuan} aria-label={'Unggah ulang berkas '+b.nama}><Upload size={16} aria-hidden/>Unggah ulang</Link>
    </li>)}</ul>
   </section>}
   </div>}
   <div className="calon-bento">
   <section className={`calon-home-hero${perluAktivasi?' calon-hero-aktivasi':''}`} aria-live="polite">
    <div>
     <span className="calon-home-status">{tahap}</span>
     {perluAktivasi&&<p className="calon-aktivasi-sapaan">Selamat bergabung di UTDI, {p?.nama}!</p>}
     <h2>{perluAktivasi?'SEGERA AKTIVASI NIM':(nimTerbit||nimAktif)&&!perluLunasiSelisih?`Selamat bergabung di UTDI, ${p?.nama}!`:arahan.judul}</h2>
     {tampilKip?<div className="calon-kip-ditetapkan">
       <p>{diterimaKip?<>Anda dinyatakan <strong>DITERIMA</strong> sebagai mahasiswa baru</>:
        <>Anda telah <strong>ditetapkan sebagai penerima KIP Kuliah</strong> pada</>} Program Studi <strong>{ringkasan.prodi}</strong>, Universitas Teknologi Digital Indonesia (UTDI).</p>
       <p>Biaya registrasi Anda ditanggung sepenuhnya melalui Program KIP Kuliah.</p>
       <dl>
        <div><dt>Status pembayaran</dt><dd><strong>LUNAS</strong></dd></div>
        <div><dt>Pembiayaan</dt><dd>KIP Kuliah (100%)</dd></div>
        <div><dt>Kewajiban pembayaran</dt><dd><strong>Rp0</strong></dd></div>
       </dl>
       <p>{berikutnyaKip}</p>
     </div>:perluAktivasi?<p className="calon-aktivasi-petunjuk"><strong>Lengkapi dan simpan data Tahap 3.</strong><br/>NIM akan aktif otomatis setelah seluruh data wajib berhasil disimpan.</p>:<p>{isiTampil}</p>}
     {tampilKip&&ringkasan.suratTersedia&&p?<SuratPenerimaanButton pendaftaranId={p.id}>Unduh surat penerimaan (PDF)</SuratPenerimaanButton>:panduanAktif?.tautan?<div className={stylesKip.aksi}>
      <Link href={arahan.url} className="v2-primary calon-hero-action">{arahan.aksi}</Link>
      <TombolGrupKip tautan={panduanAktif.tautan}/>
     </div>:<Link href={arahan.url} className="v2-primary calon-hero-action">{perluAktivasi?'Lengkapi sekarang':arahan.aksi}</Link>}
    </div>

   </section>
   {p&&<>
    <article className="v2-panel calon-home-meta"><PasFotoCalon pendaftaranId={p.id}/>
     {nimAktif&&ringkasan.nomorNim?<><small>NIM</small><strong className="calon-home-nim">{ringkasan.nomorNim}</strong><small>Program studi</small><span className="calon-home-prodi">{ringkasan.prodi}</span></>:<><small>No. pendaftaran</small><strong>{p.nomor}</strong><span>{ringkasan.prodi}</span></>}
    </article>
    <JadwalKipCalon seleksi={seleksiAktif} galat={galatJadwal}/>
    {panduanAktif&&<PanduanKipCalon panduan={panduanAktif}/>}
    {galatKip&&kipMenunggu&&<p className="v2-error" role="alert">Panduan KIP belum dapat dimuat. <button type="button" onClick={kabarkanPerkembanganCalon}>Coba lagi</button></p>}
    <article className="v2-panel"><small>Penerimaan</small><h3>{p.mundur_pada?'Ditutup':p.status==='ditolak'?'Tidak diterima':mundurKip?'Mundur dari KIP':selesai?'Diterima':'Dalam proses'}</h3><Link href="/calon/pendaftaran">{ringkasan.suratTersedia?'Pendaftaran dan surat':'Lihat pendaftaran'}</Link></article>
    <article className="v2-panel"><small>Pembayaran registrasi</small><h3>{penerimaKip&&(!selesai||registrasiLunas)?'Lunas · KIP (Rp0)':registrasiLunas?'Lunas':selesai?'Periksa tagihan':'Menunggu penerimaan'}</h3><Link href="/calon/tagihan">{registrasiLunas?'Riwayat pembayaran':'Lihat pembayaran'}</Link></article>
    <article className="v2-panel calon-bento-regis"><small>Registrasi &amp; NIM</small><h3>{nimAktif?'NIM aktif':perluLunasiSelisih?'Menunggu pelunasan registrasi':nimTerbit?'Lengkapi data':registrasiLunas?'Menunggu penerbitan':'Belum tersedia'}</h3>{nimTerbit||nimAktif?<p>{nimAktif?'Bukti NIM tersedia.':'Aktifkan NIM setelah data tersimpan.'}</p>:<p>{registrasiLunas?'Admisi sedang menyiapkan NIM.':'NIM diproses setelah registrasi selesai.'}</p>}</article>
   </>}
   </div>
  </>}
 </main>;
}
