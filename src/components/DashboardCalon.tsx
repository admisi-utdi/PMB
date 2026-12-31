'use client';
import {PasFotoCalon} from './PasFotoCalon';
import Link from 'next/link';
import {useAkunPortal} from './PortalShell';
import {SkeletonLoader} from './SkeletonLoader';
import {PanduanKipCalon,TombolGrupKip} from './PanduanKipCalon';
import stylesKip from './PanduanKip.module.css';
import {JadwalKipCalon} from './JadwalKipCalon';
import {kabarkanPerkembanganCalon} from '@/lib/perkembangan-calon';
import {SuratPenerimaanButton} from './SuratPenerimaanButton';
import {FilePenLine,Upload} from 'lucide-react';
import {PersetujuanSubsidiKipCalon} from './PersetujuanSubsidiKipCalon';

import {useInfoCalon} from './PemberitahuanCalon';

const uang=(nilai:number)=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(nilai);

export function DashboardCalon(){
 const akun=useAkunPortal();
 const {ringkasan,muat,galat,galatKip,p,kipMenunggu,penerimaKip,verifikasiKip,tarifPengganti,
  seleksiAktif,galatJadwal,mundurKip,panduanAktif,agenda,koreksi,perbaikan,urlPerbaikan,
  statusBaru,bacaPemberitahuan}=useInfoCalon();
 const perluLunasiSelisih=!!ringkasan?.nimSudahDiterbitkan&&!ringkasan.nimAktif&&!ringkasan.tagihanLunas;
 const diterimaKip=penerimaKip&&p?.status==='diterima';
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
  tarifPengganti&&p.status!=='diterima'?{judul:p.rincian_biaya?.persetujuan_subsidi_kip==='menunggu'?'Jawab penawaran Subsidi 500':'Tarif kuliah sudah ditetapkan',isi:p.rincian_biaya?.persetujuan_subsidi_kip==='menunggu'?'Anda tidak lolos seleksi KIP. Periksa penawaran Subsidi 500 dan beri jawaban di Beranda.':p.rincian_biaya?.persetujuan_subsidi_kip==='ditolak'?'Anda tidak bersedia menerima Subsidi 500. Admisi sedang meninjau pilihan pembiayaan berikutnya.':'Anda tidak lolos seleksi KIP. Tarif '+tarifPengganti+' telah dicatat. Tunggu keputusan penerimaan PMB.',url:p.rincian_biaya?.persetujuan_subsidi_kip==='menunggu'?'/calon#penawaran-subsidi':'/calon/biaya',aksi:p.rincian_biaya?.persetujuan_subsidi_kip==='menunggu'?'Lihat penawaran':'Lihat rincian pembiayaan'}:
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
   {p&&p.rincian_biaya?.persetujuan_subsidi_kip&&<div id="penawaran-subsidi"><PersetujuanSubsidiKipCalon pendaftaran={p}/></div>}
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

