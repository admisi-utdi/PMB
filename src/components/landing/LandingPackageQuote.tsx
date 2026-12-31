'use client';

import {useState} from 'react';
import Link from 'next/link';
import type {Quote} from '../PackageDetails';
import {labelKomponenPaket,labelRplPublik} from '@/lib/paket-label';
import {labelKelasPmb} from '@/lib/kelas-pmb';
import {useCms} from './CmsProvider';
import {bacaKip} from '@/lib/kip-content';

const rupiah=(value:number|null|undefined)=>value==null?'Belum ditetapkan':`Rp ${new Intl.NumberFormat('id-ID').format(value)}`;

type Props={quote:Quote;outcomes:Quote[];prodiName?:string;jenjang?:string;beasiswa?:string};

export default function LandingPackageQuote({quote,outcomes,prodiName,jenjang,beasiswa}:Props){
 const cms=useCms();
 const kip=cms.kip??bacaKip(beasiswa);
 const kipDesil=kip.syarat.find(item=>/desil/i.test(item));
 const [sksPerkiraan,setSksPerkiraan]=useState('');
 const sksNumber=sksPerkiraan.trim()===''?null:Number(sksPerkiraan);
 const validSks=sksNumber!==null&&Number.isInteger(sksNumber)&&sksNumber>=0&&sksNumber<=60;
 const sppAwal=quote.biaya_berkala*(quote.satuan_berkala==='bulan'?(quote.bulan_awal??3):1);
 const perkiraanAwal=validSks&&sksNumber!==null?quote.ipi_awal+quote.kemahasiswaan+sppAwal+quote.anvullen_per_sks*sksNumber:null;
 const cadangan=outcomes.find(o=>o.hasil==='tidak_lolos');
 const row=(name:string,amount:number|null|undefined,key:string,total=false)=><div className={`landing-cost-line${total?' landing-cost-line--total':''}`} key={key}><span>{name}</span><strong>{rupiah(amount)}</strong></div>;

 if(quote.kelompok==='kip'&&quote.hasil==='menunggu')return <>
  <h3>KIP Kuliah · {prodiName}</h3>
  <p className="landing-cost-notice">Pengajuan KIP Kuliah menunggu hasil seleksi. Biaya kuliah belum menjadi tagihan sebelum keputusan resmi.</p>
  <p><strong>Syarat wajib:</strong> {kipDesil??'Wajib mengunggah bukti Desil DTSEN; Desil 5–6 diperiksa Admisi.'} <a href="#beasiswa">Lihat seluruh persyaratan KIP Kuliah</a>.</p>
  <div className="landing-cost-estimate"><h4>Jika KIP Kuliah tidak lolos</h4>{cadangan?<>
   <p>Tarif berikut berlaku jika Admisi menyetujui subsidi. Jika tidak, biaya mengikuti tarif Mandiri normal prodi.</p>
   {cadangan.ipi_awal>0&&row('IPI sekali bayar',cadangan.ipi_awal,'ipi')}
   {cadangan.kemahasiswaan>0&&row('Dana kemahasiswaan sekali bayar',cadangan.kemahasiswaan,'kemahasiswaan')}
   {row(`SPP per ${cadangan.satuan_berkala}`,cadangan.biaya_berkala,'spp')}
   {cadangan.tagihan_pertama!=null&&row('Tagihan pertama'+(cadangan.bulan_awal!=null?` (termasuk SPP ${cadangan.bulan_awal} bulan)`:''),cadangan.tagihan_pertama,'awal',true)}
  </>:<p>Admisi akan memverifikasi tarif subsidi atau Mandiri normal.</p>}</div>
  <p className="landing-cost-disclaimer">Jika KIP Kuliah lolos, pembiayaan mengikuti keputusan program. Nilai resmi akan muncul pada tagihan calon.</p>
  <Link prefetch={false} className="landing-cost-cta" href="/masuk">Lanjut ke akun pendaftaran</Link>
 </>;

 return <>
  <h3>{quote.jalur==='rpl'?`RPL · ${labelRplPublik(quote.kategori_rpl,quote.kelas,jenjang)}`:`${quote.nama_paket} · ${labelKelasPmb(quote.kelas,jenjang)}`}</h3>
  {quote.hasil==='menunggu'&&<p className="landing-cost-notice">Menunggu hasil seleksi. Biaya akhir mengikuti keputusan kampus.</p>}
  <div className="landing-cost-totals"><article><h3>Biaya pendaftaran</h3><strong>{rupiah(quote.biaya_daftar)}</strong></article><article><h3>IPI</h3><strong>{rupiah(quote.ipi_awal)}</strong><p>{quote.kelompok==='rpl'?'RPL tanpa IPI.':'Paket ini tidak mencicil IPI.'}</p></article><article><h3>SPP</h3><strong>{rupiah(quote.biaya_berkala)}</strong><p>{quote.satuan_berkala==='sekali'?'Sekaligus sampai lulus.':`Per ${quote.satuan_berkala}.`}</p></article></div>
  {quote.satuan_berkala==='bulan'&&quote.biaya_berkala>0&&<p className="landing-cost-notice"><strong>{quote.bulan_awal??3} bulan SPP awal: {rupiah(sppAwal)}.</strong> Berikutnya, SPP ditagih bulanan. {quote.menunggu_asesmen?'Total awal menunggu asesmen Anvullen.':''}</p>}
  {quote.jalur==='rpl'&&<div className="landing-cost-estimate"><h4>Estimasi pembayaran kuliah pertama</h4><p>Tarif Anvullen <strong>{rupiah(quote.anvullen_per_sks)} per SKS</strong>. Jumlah SKS hasil konversi ditetapkan melalui asesmen.</p><label>Perkiraan SKS hasil konversi<input type="number" min="0" max="60" step="1" inputMode="numeric" value={sksPerkiraan} onChange={e=>setSksPerkiraan(e.target.value)} placeholder="Isi jumlah SKS perkiraan"/></label>{sksPerkiraan!==''&&!validSks&&<small role="alert">Isi bilangan bulat antara 0 dan 60 SKS.</small>}{row(`SPP ${quote.bulan_awal??3} bulan pertama`,sppAwal,'spp')}{row('Kemahasiswaan sekali bayar',quote.kemahasiswaan,'kemahasiswaan')}<div className="landing-cost-line"><span>Anvullen {validSks?`${sksNumber} SKS`:'menunggu perkiraan SKS'} × {rupiah(quote.anvullen_per_sks)}</span><strong>{validSks&&sksNumber!==null?rupiah(sksNumber*quote.anvullen_per_sks):'Belum dihitung'}</strong></div><div className="landing-cost-line landing-cost-line--total"><span>Estimasi pembayaran pertama</span><strong>{perkiraanAwal===null?'Isi perkiraan SKS':rupiah(perkiraanAwal)}</strong></div><small>Biaya pendaftaran dibayar terpisah. Estimasi ini bukan tagihan; SKS dan nominal final mengikuti asesmen serta tagihan resmi.</small></div>}
  <details open><summary>Rincian komponen paket</summary>{quote.rincian.map(r=>row(labelKomponenPaket(r.kode,r.nama,quote.satuan_berkala),r.nominal,r.kode))}{quote.tagihan_pertama!=null&&row('Tagihan kuliah pertama',quote.tagihan_pertama,'tagihan_pertama',true)}</details>
  {quote.menunggu_asesmen&&<p>Biaya Anvullen menunggu penetapan SKS melalui asesmen.</p>}
  {outcomes.length>0&&<div className="landing-cost-notice"><h3>Kemungkinan setelah hasil keluar</h3>{outcomes.map(o=><p key={o.paket_id}><strong>{o.hasil==='lolos'?'Jika lolos':'Jika tidak lolos'}:</strong> {o.kelompok==='kip'&&o.hasil==='lolos'?'Seluruh komponen biaya Rp 0.':`IPI ${rupiah(o.ipi_awal)}; SPP ${rupiah(o.biaya_berkala)} per ${o.satuan_berkala}.`}</p>)}</div>}
  <p className="landing-cost-disclaimer">Perhitungan mengikuti paket yang diterbitkan kampus. Nominal akhir pada tagihan calon dapat berubah setelah verifikasi.</p><Link prefetch={false} className="landing-cost-cta" href="/masuk">Lanjut ke akun pendaftaran</Link>
 </>;
}
