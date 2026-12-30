'use client';
import {sisaTagihan} from '@/lib/sisa-tagihan';
import {nominalVoucherKip,registrasiDitanggungKip,registrasiKipLunas,registrasiTerverifikasi} from '@/lib/pembayaran-pmb';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {createPmbClient} from '@/lib/supabase';
import {formatTanggalId,formatTanggalWaktuId} from '@/lib/format-tanggal-id';
import {ADMISSION_CONTACT} from '../../config/contact';
import {useAkunPortal} from './PortalShell';
import {SkeletonLoader} from './SkeletonLoader';
import {useStatusSeleksiKip} from './JadwalKipCalon';
import {labelTarifPenggantiKip} from '@/lib/progres-kip';
import {usePembaruanCalon} from './usePembaruanCalon';

type Pendaftaran={id:string;nomor:string;nama:string;status:string;mundur_pada:string|null;hasil_pembiayaan:string|null;rincian_biaya:{biaya_daftar?:number;tagihan_pertama?:number;biaya_berkala?:number;kelompok?:string;verifikasi_tarif_kip?:string;individual?:{cara:string}}|null};
type Tagihan={kredit_pengalihan?:number;rincian?:{kode:string;nama?:string;nominal:number;pertama?:boolean}[];id:string;jenis:string;urutan:number;nominal:number;jatuh_tempo:string;status:string;nomor_keuangan:string|null;pembayar:string};
const namaTagihan:Record<string,string>={pendaftaran:'Biaya pendaftaran',kuliah_pertama:'Tagihan registrasi',ipi:'Angsuran IPI',berkala:'Biaya kuliah berkala'};
const rupiah=(nilai:number)=>`Rp ${new Intl.NumberFormat('id-ID').format(nilai)}`;

export function PembayaranCalon(){
 const akun=useAkunPortal(),db=useMemo(()=>createPmbClient(),[]);
 const [validasi,setValidasi]=useState<Record<string,string>>({});
 const [saldo,setSaldo]=useState(0);
 const [pendaftaran,setPendaftaran]=useState<Pendaftaran|null>(null),[tagihan,setTagihan]=useState<Tagihan[]>([]),[petunjuk,setPetunjuk]=useState(''),[muat,setMuat]=useState(true),[galat,setGalat]=useState('');
 const versi=usePembaruanCalon();
 useEffect(()=>{if(!akun?.id)return;let hidup=true;setGalat('');void(async()=>{
  const {data,error}=await db.from('pendaftaran').select('id,nomor,nama,status,mundur_pada,hasil_pembiayaan,rincian_biaya').eq('pengguna_id',akun.id).order('dikirim_pada',{ascending:false}).limit(1);
  if(error)throw error;
  const p=(data?.[0]??null) as Pendaftaran|null;
  if(!p){if(hidup)setPendaftaran(null);return}
  const [bill,waktu,balance]=await Promise.all([
   db.from('tagihan').select('id,jenis,urutan,nominal,kredit_pengalihan,jatuh_tempo,status,nomor_keuangan,pembayar,rincian').eq('pendaftaran_id',p.id).order('jatuh_tempo',{ascending:true}),
   db.rpc('waktu_validasi_tagihan_calon_pmb',{p_pendaftaran:p.id}),
   db.from('saldo_pengalihan_pmb').select('nominal').eq('pendaftaran_id',p.id).maybeSingle()
  ]);
  if(bill.error)throw bill.error;
  if(hidup){setSaldo(Number(balance.data?.nominal??0));setPendaftaran(p);setTagihan((bill.data??[]) as Tagihan[]);setValidasi(Object.fromEntries((waktu.data??[]).map((x:{tagihan_id:string;divalidasi_pada:string})=>[x.tagihan_id,x.divalidasi_pada])))}
 })().catch(e=>{if(hidup)setGalat(e instanceof Error?e.message:'Pembayaran belum dapat dibaca.')}).finally(()=>{if(hidup)setMuat(false)});return()=>{hidup=false}},[akun?.id,db,versi]);
 const diterima=pendaftaran?.status==='diterima';
 const daftar=tagihan.filter(t=>t.jenis==='pendaftaran');
 const daftarLunas=(pendaftaran?.rincian_biaya?.biaya_daftar===0||daftar.some(t=>t.nominal>0))&&daftar.every(t=>t.nominal<=0||t.status==='lunas');
 const kipMenunggu=pendaftaran?.hasil_pembiayaan==='menunggu'&&pendaftaran.rincian_biaya?.kelompok==='kip';
 const penerimaKip=registrasiDitanggungKip(pendaftaran);
 const tungguPmb=penerimaKip&&!diterima;
 const verifikasiKip=kipMenunggu&&pendaftaran?.rincian_biaya?.verifikasi_tarif_kip==='menunggu';
 const tarifPengganti=labelTarifPenggantiKip(pendaftaran?.rincian_biaya?.verifikasi_tarif_kip,pendaftaran?.rincian_biaya?.biaya_berkala);
 const {seleksi}=useStatusSeleksiKip(db,kipMenunggu&&!verifikasiKip);
 const mundurKip=seleksi?.id===pendaftaran?.id&&!!seleksi?.mundur;
 const terlihat=tagihan.filter(t=>t.jenis==='pendaftaran'||t.jenis==='ipi'||diterima);
 const registrasiLunas=diterima&&registrasiTerverifikasi(pendaftaran,tagihan);
 const ditutup=!!pendaftaran?.mundur_pada||pendaftaran?.status==='ditolak';
 const statusPembayaran=ditutup?'Riwayat pembayaran':
  mundurKip?'Seleksi KIP ditutup':
  penerimaKip||registrasiLunas?'Registrasi lunas':
  verifikasiKip?'Menunggu verifikasi tarif':
  !daftarLunas?'Menunggu pembayaran pendaftaran':
  kipMenunggu?'Menunggu hasil pembiayaan KIP':
  diterima?'Menunggu pelunasan registrasi':
  tarifPengganti?'Tarif kuliah telah ditetapkan':
  pendaftaran?.rincian_biaya?.biaya_daftar===0?'Pendaftaran gratis':'Biaya pendaftaran lunas';
 return <main className="v2-main pembayaran-calon">
  <h1>Tagihan saya</h1>
  {galat&&<p className="v2-error" role="alert">{galat}</p>}
  {muat?<SkeletonLoader label="Memuat informasi pembayaran"/>:!pendaftaran?<section className="v2-panel"><p>Belum ada pendaftaran.</p><Link href="/calon/pendaftaran">Mulai pendaftaran</Link></section>:<>
   <section className="v2-panel pembayaran-calon-head" aria-label="Perkembangan pembayaran">
    <small>{pendaftaran.nomor} · {pendaftaran.nama}</small>
    <h2>{statusPembayaran}</h2>
    {!ditutup&&!diterima&&tarifPengganti&&<p>{tarifPengganti}</p>}
   </section>
   {saldo>0&&<p className="v2-note">Kelebihan pembayaran dari koreksi: <strong>{rupiah(saldo)}</strong>. Hubungi Keuangan untuk penetapan penggunaannya atau pengembalian dana.</p>}
   <section id="tagihan" className="v2-panel">
    <div className="calon-tagihan-heading"><div><h2>Daftar tagihan</h2>{penerimaKip?<p>Biaya registrasi ditanggung oleh <strong>KIP Kuliah (100%)</strong>. Kewajiban pembayaran Anda <strong>Rp0</strong>.</p>:<p>Biaya pendaftaran tetap tampil setelah lunas. Tagihan registrasi tersedia setelah Anda diterima.</p>}</div><Link href="/calon/biaya">{diterima||penerimaKip?'Rincian pembiayaan':'Simulasi biaya'}</Link></div>
    {tungguPmb&&<div className="calon-tagihan-summary"><strong>Tagihan registrasi</strong><span className="calon-tagihan-status is-paid">Lunas · KIP (Rp0)</span></div>}
    {terlihat.length?<div className="calon-tagihan-list">{terlihat.map(t=>{
     const sisa=sisaTagihan(t);
     const bolehBayar=sisa>0&&t.pembayar==='calon'&&t.status!=='menunggu'&&
      (t.jenis==='pendaftaran'||t.jenis==='ipi'||(t.jenis==='kuliah_pertama'||t.jenis==='berkala')&&diterima&&daftarLunas);
     const terbuka=bolehBayar&&petunjuk===t.id;
     const waktuLunas=validasi[t.id];
     const voucher=nominalVoucherKip(t);
     const kipLunas=registrasiKipLunas(t);
     const individual=!kipLunas&&pendaftaran.rincian_biaya?.individual&&t.jenis!=='pendaftaran';
     const dana=t.rincian?.find(x=>x.kode==='kemahasiswaan'&&x.pertama!==false&&x.nominal>0);
     const status=kipLunas?'Lunas · KIP':t.nominal===0?'Tidak ditagihkan':t.status==='lunas'?'Lunas':t.status==='menunggu'?'Menunggu verifikasi':'Belum dibayar';
     return <article key={t.id} className="calon-tagihan-item">
      <div className="calon-tagihan-summary"><div><strong>{namaTagihan[t.jenis]??t.jenis}{t.urutan>1?` ${t.urutan}`:''}</strong><span className={`calon-tagihan-status ${t.nominal===0||t.status==='lunas'?'is-paid':t.status==='menunggu'?'is-waiting':'is-unpaid'}`}>{status}</span></div><b>{rupiah(t.nominal)}</b></div>
      {voucher!==null&&<p>Tarif registrasi {rupiah(voucher)} · Ditanggung KIP Kuliah <strong>{rupiah(voucher)}</strong></p>}
      {!!t.kredit_pengalihan&&<p>Pengalihan pembayaran <b>{rupiah(t.kredit_pengalihan)}</b> · Sisa bayar <b>{rupiah(sisa)}</b></p>}
      {individual&&!!t.rincian?.length&&<dl>
       {t.rincian.map(x=><div className="v2-detail" key={x.kode}><dt>{x.nama}</dt><dd>{rupiah(x.nominal)}</dd></div>)}
      </dl>}
      {!individual&&dana&&<p>Termasuk dana kemahasiswaan <b>{rupiah(dana.nominal)}</b> (sekali bayar).</p>}
      {t.nominal>0&&<div className="calon-tagihan-row">
       <small>
        {t.status==='lunas'&&<>Validasi lunas · {waktuLunas?<time dateTime={waktuLunas}>{formatTanggalWaktuId(waktuLunas)} WIB</time>:'Waktu validasi tidak tercatat'} · </>}
        Jatuh tempo {formatTanggalId(t.jatuh_tempo)}
       </small>
       {bolehBayar&&<button type="button" aria-expanded={terbuka} aria-controls={`cara-bayar-${t.id}`}
        onClick={()=>setPetunjuk(terbuka?'':t.id)}>{terbuka?'Tutup cara bayar':'Cara bayar'}</button>}
      </div>}
      {t.nominal>0&&!bolehBayar&&t.nomor_keuangan&&<p>Nomor VA / pembayaran: <b>{t.nomor_keuangan}</b></p>}
      {terbuka&&<div id={`cara-bayar-${t.id}`} className="calon-tagihan-detail">
       <p>{t.nomor_keuangan?<>Nomor VA / pembayaran: <b>{t.nomor_keuangan}</b></>:'Nomor VA belum tercatat pada tagihan ini.'}</p>
       <div className="petunjuk-pembayaran" role="region" aria-label={`Cara membayar ${namaTagihan[t.jenis]??t.jenis}`}>
        <h3>Cara membayar</h3>
        <p>Jumlah yang perlu dibayar: <b>{rupiah(sisa)}</b>.</p>
        <p>Jika VA tersedia di portal pembayaran UTDI, selesaikan transaksi di sana. Setelah membayar, kembali ke halaman ini untuk memeriksa apakah Keuangan sudah mencatat status Lunas.</p>
        <p>Alternatifnya, transfer ke <b>BNI 0030436213</b> atas nama <b>UNIVERSITAS TEKNOLOGI DIGITAL INDONESIA</b>.</p>
        <p>Untuk transfer bank, kirim bukti ke WhatsApp Admisi <b>{ADMISSION_CONTACT.phone}</b>. Verifikasi manual dilakukan pada hari kerja.</p>
        <div className="calon-payment-actions">
         <a className="v2-primary" href="https://pmb.utdi.ac.id" target="_blank" rel="noopener noreferrer">Buka portal pembayaran UTDI</a>
         <a className="pembayaran-wa" href={ADMISSION_CONTACT.paymentWhatsappHref} target="_blank" rel="noopener noreferrer">Konfirmasi transfer via WhatsApp</a>
        </div>
       </div>
      </div>}
     </article>
    })}</div>:<p>{ditutup||mundurKip?'Tidak ada tagihan.':tungguPmb&&daftarLunas?'Tidak ada pembayaran yang perlu dilakukan.':
      verifikasiKip?'Anda tidak lolos KIP. Tunggu verifikasi tarif oleh Admisi.':
      kipMenunggu?'Tagihan kuliah menunggu hasil seleksi KIP.':tarifPengganti&&!diterima?'Menunggu keputusan penerimaan PMB.':'Tagihan sedang disiapkan Keuangan UTDI.'}</p>}
   </section>
  </>}
 </main>;
}
