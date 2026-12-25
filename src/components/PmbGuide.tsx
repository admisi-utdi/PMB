'use client';

import { useState } from 'react';

type Program = { id: string; name: string; degree: string };
type Pathway = { id: string; name: string; kind: string };
type Offer = { id: string; program_id: string; pathway_id: string; learning_mode: string; class_type: string; rpl_variant: string; funding_type: string; payment_mode: string; starts_on: string; ends_on: string };
type Quote = { registration_fee_idr: number; first_installment_idr: number; first_semester_idr: number; breakdown?: {code:string;label:string;amount_idr:number;charge_at:string}[] };
const rupiah = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);
const dateLabel = (value: string) => new Intl.DateTimeFormat('id-ID', { dateStyle:'long', timeZone:'Asia/Jakarta' }).format(new Date(`${value}T12:00:00+07:00`));

export function PmbGuide({ programs, pathways, programId, onProgramChange, offers, quotes }: { programs: Program[]; pathways: Pathway[]; programId: string; onProgramChange: (id: string) => void; offers: Offer[]; quotes: Record<string, Quote> }) {
  const [learning, setLearning] = useState('offline');
  const [classType, setClassType] = useState('regular');
  const [working, setWorking] = useState('no');
  const [rpl, setRpl] = useState('none');
  const [funding, setFunding] = useState('self');
  const [payment, setPayment] = useState('monthly');
  const [selection, setSelection] = useState('raport');
  const [channel, setChannel] = useState('general');
  const program = programs.find(item => item.id === programId);
  const programOffers = offers.filter(offer => offer.program_id === programId);
  const firstStart = offers.length ? offers.map(offer=>offer.starts_on).sort()[0] : '';
  const lastEnd = offers.length ? offers.map(offer=>offer.ends_on).sort().at(-1) ?? '' : '';
  const reasons: string[] = [];
  if (classType === 'employee' && working === 'no') reasons.push('Kelas Karyawan mensyaratkan calon mahasiswa sudah bekerja.');
  if (funding === 'kipk') reasons.push('KIP Kuliah memerlukan verifikasi kelayakan setelah calon lolos seleksi masuk.');
  const matchingOffer = offers.find(offer => offer.program_id === programId && offer.learning_mode === learning && offer.class_type === classType &&
    (rpl !== 'none' ? offer.rpl_variant === rpl : offer.rpl_variant === 'none' && offer.pathway_id === (channel === 'partnership' ? 'kemitraan' : selection)) &&
    offer.funding_type === funding && offer.payment_mode === payment);
  const activeQuote = matchingOffer && quotes[matchingOffer.id];
  if (program && !programOffers.length) reasons.push('Belum ada penawaran aktif untuk program studi ini.');
  else if (program && !matchingOffer) reasons.push('Kombinasi ini belum diterbitkan. Coba pilihan lain.');
  const valid = Boolean(program && matchingOffer && activeQuote && !(classType === 'employee' && working === 'no'));

  return <>
    <section className="pmb-section pmb-guide" id="informasi"><div className="pmb-heading"><span>KENALI PMB UTDI</span><h2>Informasi penting sebelum memilih.</h2><p>Mulai dari jadwal, jalur, syarat, dan biaya. Informasi yang belum ditetapkan ditandai agar calon tidak salah memahami simulasi.</p></div>
      <div className="pmb-info-grid">
        <article><span>01 / JADWAL</span><h3>Kapan pendaftaran dibuka?</h3><p>{offers.length ? `Penawaran aktif berlaku dari ${dateLabel(firstStart)} sampai paling lambat ${dateLabel(lastEnd)}. Tanggal akhir dapat berbeda menurut prodi dan jalur.` : 'Belum ada jalur pendaftaran yang aktif. Jadwal akan tampil setelah admisi menerbitkan penawaran.'}</p><a href="#simulasi">Coba pilihan jalur ↗</a></article>
        <article><span>02 / BIAYA</span><h3>Berapa yang perlu disiapkan?</h3><p>Biaya daftar, tagihan kuliah pertama, dan total semester 1 ditampilkan terpisah. {offers.length ? 'Coba kombinasinya untuk melihat nominal yang tersedia.' : 'Tarif 2027 belum diterbitkan.'}</p><a href="#biaya">Lihat rincian ↗</a></article>
        <article><span>03 / SYARAT</span><h3>Apa syarat awalnya?</h3><p>Kelas Karyawan mensyaratkan calon sudah bekerja. RPL memerlukan dokumen riwayat pendidikan. Syarat akhir tiap jalur mengikuti ketentuan admisi.</p><a href="#simulasi">Periksa kecocokan ↗</a></article>
        <article><span>04 / PILIHAN MASUK</span><h3>Pilihannya apa saja?</h3><p>Non-RPL dan RPL adalah skema masuk. Rapor, UTBK, TKA, prestasi, dan tes adalah dasar seleksi. KIP Kuliah merupakan pembiayaan. Pilihan aktif mengikuti konfigurasi yang diterbitkan.</p><a href="#simulasi">Jelajahi kombinasi ↗</a></article>
      </div>
    </section>
    <section className="pmb-section pmb-simulator" id="simulasi"><div className="pmb-heading"><span>SIMULASI TANPA AKUN</span><h2>Coba skema yang sesuai.</h2><p>Ubah pilihan di bawah untuk melihat kecocokan awal. {offers.length ? 'Nominal yang muncul berasal dari penawaran aktif.' : 'Hasil biaya akan mengikuti tarif resmi saat konfigurasi PMB diterbitkan.'}</p></div>
      <div className="pmb-sim-layout"><div className="pmb-sim-form">
        <label>Program studi<select value={programId} onChange={event => onProgramChange(event.target.value)}><option value="">Pilih program studi</option>{programs.map(item => <option key={item.id} value={item.id}>{item.degree} {item.name}</option>)}</select></label>
        <label>Cara belajar<select value={learning} onChange={event => setLearning(event.target.value)}><option value="offline">Tatap muka</option><option value="smart_learning">Smart Learning</option><option value="hybrid">Hybrid</option></select></label>
        <label>Kelas<select value={classType} onChange={event => setClassType(event.target.value)}><option value="regular">Reguler</option><option value="employee">Karyawan</option></select></label>
        {classType === 'employee' && <label>Sudah bekerja?<select value={working} onChange={event => setWorking(event.target.value)}><option value="no">Belum</option><option value="yes">Sudah</option></select></label>}
        <label>Skema masuk<select value={rpl} onChange={event => setRpl(event.target.value)}><option value="none">Non-RPL</option><option value="internal">RPL Internal</option><option value="external">RPL Eksternal</option></select></label>
        {rpl === 'none' && <><label>Dasar seleksi<select value={selection} onChange={event => setSelection(event.target.value)}>{pathways.filter(path => path.kind === 'selection').map(path => <option key={path.id} value={path.id}>{path.name}</option>)}</select></label><label>Kanal pendaftaran<select value={channel} onChange={event => setChannel(event.target.value)}><option value="general">Umum</option><option value="partnership">Kemitraan</option></select></label></>}
        <label>Pembiayaan<select value={funding} onChange={event => setFunding(event.target.value)}><option value="self">Biaya sendiri</option><option value="kipk">KIP Kuliah</option><option value="subsidy">Subsidi / beasiswa</option><option value="partnership">Dibiayai mitra</option></select></label>
        <label>Cara pembayaran<select value={payment} onChange={event => setPayment(event.target.value)}><option value="monthly">Bulanan</option><option value="semester">Semesteran</option><option value="full">Lunas</option></select></label>
      </div><aside className="pmb-sim-result" aria-live="polite"><span>{offers.length ? 'HASIL PENAWARAN AKTIF' : 'HASIL SIMULASI AWAL'}</span><h3>{!program ? 'Pilih prodi untuk mulai.' : valid ? 'Kombinasi tersedia.' : 'Perlu menyesuaikan pilihan.'}</h3>{program && <p>{program.degree} {program.name} · {payment === 'monthly' ? 'Bulanan' : payment === 'semester' ? 'Semesteran' : 'Lunas'}</p>}{reasons.length > 0 && <ul>{reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>}{!offers.length && program && <p>Konfigurasi dan tarif resmi belum diterbitkan.</p>}<div className="pmb-sim-fee"><small>Biaya pendaftaran · jatuh tempo 7 hari setelah daftar</small><strong>{activeQuote ? rupiah(activeQuote.registration_fee_idr) : 'Belum ditetapkan'}</strong><small>Tagihan kuliah pertama · H+30 setelah diterima</small><strong>{activeQuote ? rupiah(activeQuote.first_installment_idr) : 'Menunggu tarif resmi'}</strong><small>Total biaya semester 1</small><strong>{activeQuote ? rupiah(activeQuote.first_semester_idr) : 'Menunggu tarif resmi'}</strong></div>{activeQuote?.breakdown?.length ? <details className="pmb-sim-breakdown"><summary>Lihat perhitungan semester 1</summary>{activeQuote.breakdown.map(item=><div key={item.code}><span>{item.label}<small>{item.charge_at==='first_installment'?'Masuk tagihan pertama':'Dibayar berikutnya'}</small></span><strong>{rupiah(item.amount_idr)}</strong></div>)}</details> : null}<a href="#pilihan">Lihat penawaran aktif ↗</a></aside></div>
    </section>
  </>;
}
