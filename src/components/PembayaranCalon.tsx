'use client';
import {sisaTagihan} from '@/lib/sisa-tagihan';
import {nominalVoucherKip,registrasiKipLunas,registrasiTerverifikasi} from '@/lib/pembayaran-pmb';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {createPmbClient} from '@/lib/supabase';
import {formatTanggalId,formatTanggalWaktuId} from '@/lib/format-tanggal-id';
import {ADMISSION_CONTACT} from '../../config/contact';
import {useAkunPortal} from './PortalShell';
import {SkeletonLoader} from './SkeletonLoader';
import {SuratPenerimaanButton} from './SuratPenerimaanButton';
import {usePembaruanCalon} from './usePembaruanCalon';

type Pendaftaran={id:string;nomor:string;nama:string;status:string;mundur_pada:string|null;hasil_pembiayaan:string|null;rincian_biaya:{biaya_daftar?:number;tagihan_pertama?:number;kelompok?:string;verifikasi_tarif_kip?:string;individual?:{cara:string}}|null};
type Tagihan={kredit_pengalihan?:number;rincian?:{kode:string;nama?:string;nominal:number;pertama?:boolean}[];id:string;jenis:string;urutan:number;nominal:number;jatuh_tempo:string;status:string;nomor_keuangan:string|null;pembayar:string};
const namaTagihan:Record<string,string>={pendaftaran:'Biaya pendaftaran',kuliah_pertama:'Tagihan registrasi',ipi:'Angsuran IPI',berkala:'Biaya kuliah berkala'};
const rupiah=(nilai:number)=>`Rp ${new Intl.NumberFormat('id-ID').format(nilai)}`;

export function PembayaranCalon(){
 const akun=useAkunPortal(),db=useMemo(()=>createPmbClient(),[]);
 const [validasi,setValidasi]=useState<Record<string,string>>({});
 const [saldo,setSaldo]=useState(0);
 const [nimStatus,setNimStatus]=useState<{terbit:boolean;aktif:boolean;ada_pdf:boolean}|null>(null);
 const [pendaftaran,setPendaftaran]=useState<Pendaftaran|null>(null),[tagihan,setTagihan]=useState<Tagihan[]>([]),[surat,setSurat]=useState(false),[petunjuk,setPetunjuk]=useState(''),[muat,setMuat]=useState(true),[galat,setGalat]=useState('');
 const versi=usePembaruanCalon();
 useEffect(()=>{if(!akun?.id)return;let hidup=true;setGalat('');void(async()=>{
  const {data,error}=await db.from('pendaftaran').select('id,nomor,nama,status,mundur_pada,hasil_pembiayaan,rincian_biaya').eq('pengguna_id',akun.id).order('dikirim_pada',{ascending:false}).limit(1);
  if(error)throw error;
  const p=(data?.[0]??null) as Pendaftaran|null;
  if(!p){if(hidup)setPendaftaran(null);return}
  const [bill,dokumen,waktu,nim,balance]=await Promise.all([
   db.from('tagihan').select('id,jenis,urutan,nominal,kredit_pengalihan,jatuh_tempo,status,nomor_keuangan,pembayar,rincian').eq('pendaftaran_id',p.id).order('jatuh_tempo',{ascending:true}),
   db.from('surat_penerimaan_pmb').select('id_drive').eq('pendaftaran_id',p.id).maybeSingle(),
   db.rpc('waktu_validasi_tagihan_calon_pmb',{p_pendaftaran:p.id}),
   db.rpc('status_nim_pmb',{p_pendaftaran:p.id}),
   db.from('saldo_pengalihan_pmb').select('nominal').eq('pendaftaran_id',p.id).maybeSingle()
  ]);
  if(bill.error||dokumen.error)throw bill.error??dokumen.error;
  if(hidup){setSaldo(Number(balance.data?.nominal??0));setPendaftaran(p);setTagihan((bill.data??[]) as Tagihan[]);setSurat(!!dokumen.data?.id_drive);setNimStatus(nim.data?.[0]??null);setValidasi(Object.fromEntries((waktu.data??[]).map((x:{tagihan_id:string;divalidasi_pada:string})=>[x.tagihan_id,x.divalidasi_pada])))}
 })().catch(e=>{if(hidup)setGalat(e instanceof Error?e.message:'Pembayaran belum dapat dibaca.')}).finally(()=>{if(hidup)setMuat(false)});return()=>{hidup=false}},[akun?.id,db,versi]);
 const diterima=pendaftaran?.status==='diterima';
 const daftar=tagihan.filter(t=>t.jenis==='pendaftaran');
 const daftarLunas=(pendaftaran?.rincian_biaya?.biaya_daftar===0||daftar.some(t=>t.nominal>0))&&daftar.every(t=>t.nominal<=0||t.status==='lunas');
 const kipMenunggu=pendaftaran?.hasil_pembiayaan==='menunggu'&&pendaftaran.rincian_biaya?.kelompok==='kip';
 const penerimaKip=pendaftaran?.hasil_pembiayaan==='lolos'&&pendaftaran.rincian_biaya?.kelompok==='kip'&&pendaftaran.rincian_biaya.tagihan_pertama===0&&!pendaftaran.mundur_pada&&pendaftaran.status!=='ditolak';
 const tungguPmb=penerimaKip&&!diterima;
 const verifikasiKip=kipMenunggu&&pendaftaran?.rincian_biaya?.verifikasi_tarif_kip==='menunggu';
 const terlihat=tagihan.filter(t=>t.jenis==='pendaftaran'||t.jenis==='ipi'||diterima);
 const registrasiLunas=diterima&&registrasiTerverifikasi(pendaftaran,tagihan);
 const perluLunasiSelisih=!!nimStatus?.terbit&&!nimStatus.aktif&&diterima&&!registrasiLunas;
 const statusPendaftaran=pendaftaran?.mundur_pada?'Mengundurkan diri':pendaftaran?.status==='ditolak'?'Tidak diterima':nimStatus?.aktif?'NIM aktif':perluLunasiSelisih?'Menunggu pelunasan registrasi':nimStatus?.ada_pdf?'NIM terbit · menunggu aktivasi':registrasiLunas?'Registrasi lunas':tungguPmb?'KIP ditetapkan':verifikasiKip?'KIP tidak lolos · Menunggu verifikasi tarif':kipMenunggu?'Menunggu seleksi KIP':diterima?'Diterima · menunggu registrasi':daftarLunas?'Menunggu pemeriksaan':'Menunggu pembayaran pendaftaran';
 const tahap=pendaftaran?.mundur_pada||pendaftaran?.status==='ditolak'?'Buka Pendaftaran untuk membaca status dan arahan Admisi.':nimStatus?.aktif?'Bukti NIM tersedia di halaman Registrasi & NIM.':perluLunasiSelisih?'Periksa sisa pembayaran registrasi. Setelah lunas, lanjutkan aktivasi NIM di halaman Registrasi & NIM.':nimStatus?.ada_pdf?'Lengkapi data keluarga dan pendidikan untuk mengaktifkan NIM.':tungguPmb?'Tunggu keputusan penerimaan PMB dari Admisi.':registrasiLunas?'Pembayaran registrasi selesai. Admisi sedang menyiapkan NIM.':verifikasiKip?'Admin sedang menetapkan tarif berdasarkan hasil verifikasi kedua.':kipMenunggu?'Biaya pendaftaran Rp0. Pantau hasil seleksi KIP di akun PMB.':diterima?'Anda diterima. Periksa tagihan registrasi untuk melanjutkan ke penerbitan NIM.':daftarLunas?'Biaya pendaftaran sudah lunas. Berkas dan keputusan penerimaan diproses Admisi.':'Selesaikan biaya pendaftaran terlebih dahulu. Setelah lunas, Admisi memeriksa berkas dan menetapkan keputusan.';
 return <main className="v2-main pembayaran-calon">
  <h1>Tagihan saya</h1>
  {galat&&<p className="v2-error" role="alert">{galat}</p>}
  {muat?<SkeletonLoader label="Memuat informasi pembayaran"/>:!pendaftaran?<section className="v2-panel"><p>Belum ada pendaftaran.</p><Link href="/calon/pendaftaran">Mulai pendaftaran</Link></section>:<>
   <section className="v2-panel pembayaran-calon-head" aria-label="Perkembangan pembayaran">
    <div><small>{pendaftaran.nomor} · {pendaftaran.nama}</small><h2>{statusPendaftaran}</h2><p>{tahap}</p></div>
    {diterima&&<div id="surat-penerimaan" className="pembayaran-surat">{surat?<SuratPenerimaanButton pendaftaranId={pendaftaran.id}>Unduh surat penerimaan (PDF)</SuratPenerimaanButton>:<span>Surat penerimaan sedang disiapkan Admisi.</span>}</div>}
   </section>
   {saldo>0&&<p className="v2-note">Kelebihan pembayaran dari koreksi: <strong>{rupiah(saldo)}</strong>. Hubungi Keuangan untuk penetapan penggunaannya atau pengembalian dana.</p>}
   <section id="tagihan" className="v2-panel">
    <div className="calon-tagihan-heading"><div><h2>Daftar tagihan</h2>{penerimaKip?<p>Biaya registrasi ditanggung oleh <strong>KIP Kuliah (100%)</strong>. Kewajiban pembayaran Anda <strong>Rp0</strong>.</p>:<p>Biaya pendaftaran tetap tampil setelah lunas. Tagihan registrasi tersedia setelah Anda diterima.</p>}</div><Link href="/calon/biaya">{diterima?'Rincian pembiayaan':'Simulasi biaya'}</Link></div>
    {tungguPmb&&<div className="calon-tagihan-summary"><strong>Tagihan registrasi</strong><span className="calon-tagihan-status is-paid">Lunas · KIP (Rp0)</span></div>}
    {terlihat.length?<div className="calon-tagihan-list">{terlihat.map(t=>{
     const bolehBayar=t.nominal>0&&t.pembayar==='calon'&&t.status!=='lunas'&&t.status!=='menunggu'&&(t.jenis==='pendaftaran'||t.jenis==='ipi'||(t.jenis==='kuliah_pertama'||t.jenis==='berkala')&&diterima&&daftarLunas);
     const terbuka=petunjuk===t.id;
     const waktuLunas=validasi[t.id];
     const voucher=nominalVoucherKip(t);
     const status=registrasiKipLunas(t)?'Lunas · KIP':t.nominal===0?'Tidak ditagihkan':t.status==='lunas'?'Lunas':t.status==='menunggu'?'Menunggu verifikasi':'Belum dibayar';
     return <article key={t.id} className="calon-tagihan-item">
      <div className="calon-tagihan-summary"><div><strong>{namaTagihan[t.jenis]??t.jenis}{t.urutan>1?` ${t.urutan}`:''}</strong><span className={`calon-tagihan-status ${t.nominal===0||t.status==='lunas'?'is-paid':t.status==='menunggu'?'is-waiting':'is-unpaid'}`}>{status}</span></div><b>{rupiah(t.nominal)}</b></div>
      {voucher!==null&&<p>Tarif registrasi {rupiah(voucher)} · Ditanggung KIP Kuliah <strong>{rupiah(voucher)}</strong></p>}
      {!!t.kredit_pengalihan&&<p>Pengalihan pembayaran <b>{rupiah(t.kredit_pengalihan)}</b> · Sisa bayar <b>{rupiah(sisaTagihan(t))}</b></p>}<div className="calon-tagihan-row"><small>{t.nominal===0?'Tidak ada pembayaran yang perlu dilakukan.':t.status==='lunas'?<>Validasi lunas · {waktuLunas?<time dateTime={waktuLunas}>{formatTanggalWaktuId(waktuLunas)} WIB</time>:'Waktu validasi tidak tercatat'}</>:<>Jatuh tempo {formatTanggalId(t.jatuh_tempo)}</>}</small><button type="button" aria-expanded={terbuka} aria-controls={`rincian-${t.id}`} onClick={()=>setPetunjuk(terbuka?'':t.id)}>{terbuka?'Tutup rincian':bolehBayar?'Lihat rincian dan cara bayar':'Lihat rincian'}</button></div>
      {terbuka&&<div id={`rincian-${t.id}`} className="calon-tagihan-detail">{pendaftaran.rincian_biaya?.individual&&t.jenis!=='pendaftaran'&&<dl>{t.rincian?.map(x=><div className="v2-detail" key={x.kode}><dt>{x.kode==='kip'&&registrasiKipLunas(t)?'KIP Kuliah (100%)':x.nama}</dt><dd>{rupiah(x.nominal)}</dd></div>)}</dl>}{t.rincian?.some(x=>x.kode==='kemahasiswaan'&&x.pertama!==false&&x.nominal>0)&&<p>Termasuk dana kemahasiswaan <b>{rupiah(t.rincian.find(x=>x.kode==='kemahasiswaan')!.nominal)}</b> (sekali bayar).</p>}{t.status==='lunas'&&t.nominal>0&&<p>Jatuh tempo {formatTanggalId(t.jatuh_tempo)}</p>}<p>{t.nominal===0?'Tidak ada nomor pembayaran untuk tagihan Rp0.':t.nomor_keuangan?<>Nomor VA / pembayaran: <b>{t.nomor_keuangan}</b></>:'Nomor VA belum tercatat pada tagihan ini.'}</p>{bolehBayar?<div className="petunjuk-pembayaran" role="region" aria-label={`Cara membayar ${namaTagihan[t.jenis]??t.jenis}`}><h3>Cara membayar</h3><p>Jumlah yang perlu dibayar: <b>{rupiah(sisaTagihan(t))}</b>.</p><p>Jika VA tersedia di portal pembayaran UTDI, selesaikan transaksi di sana. Setelah membayar, kembali ke halaman ini untuk memeriksa apakah Keuangan sudah mencatat status Lunas.</p><p>Alternatifnya, transfer ke <b>BNI 0030436213</b> atas nama <b>UNIVERSITAS TEKNOLOGI DIGITAL INDONESIA</b>.</p><p>Untuk transfer bank, kirim bukti ke WhatsApp Admisi <b>{ADMISSION_CONTACT.phone}</b>. Verifikasi manual dilakukan pada hari kerja.</p><div className="calon-payment-actions"><a className="v2-primary" href="https://pmb.utdi.ac.id" target="_blank" rel="noopener noreferrer">Buka portal pembayaran UTDI</a><a className="pembayaran-wa" href={ADMISSION_CONTACT.paymentWhatsappHref} target="_blank" rel="noopener noreferrer">Konfirmasi transfer via WhatsApp</a></div></div>:<p className="calon-tagihan-note">{t.nominal===0?'Tagihan ini tidak memerlukan pembayaran.':t.status==='lunas'?'Pembayaran sudah tercatat lunas.':t.status==='menunggu'?'Pembayaran sedang menunggu verifikasi Keuangan.':'Hubungi Keuangan UTDI bila tagihan ini perlu diklarifikasi.'}</p>}</div>}
     </article>
    })}</div>:<p>{tungguPmb&&daftarLunas?'Tidak ada pembayaran yang perlu dilakukan.':kipMenunggu?'Biaya pendaftaran tidak ditagihkan selama pengajuan KIP.':'Tagihan sedang disiapkan Keuangan UTDI.'}</p>}
   </section>
  </>}
 </main>;
}
