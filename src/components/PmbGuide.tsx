'use client';

import { useState } from 'react';

type Program = { id: string; name: string; degree: string };

const availability: Record<string, { smart: boolean; employee: boolean; rpl: boolean; kip: boolean }> = {
  IF: { smart: true, employee: true, rpl: true, kip: true },
  SI: { smart: true, employee: true, rpl: true, kip: true },
  TK: { smart: false, employee: false, rpl: false, kip: true },
  BD: { smart: true, employee: false, rpl: true, kip: true },
  MR: { smart: false, employee: false, rpl: false, kip: true },
  MTI: { smart: false, employee: true, rpl: true, kip: false },
};

export function PmbGuide({ programs, programId, onProgramChange }: { programs: Program[]; programId: string; onProgramChange: (id: string) => void }) {
  const [learning, setLearning] = useState('offline');
  const [classType, setClassType] = useState('regular');
  const [working, setWorking] = useState('no');
  const [rpl, setRpl] = useState('no');
  const [funding, setFunding] = useState('self');
  const [payment, setPayment] = useState('monthly');
  const [selection, setSelection] = useState('raport');
  const program = programs.find(item => item.id === programId);
  const rule = availability[programId];
  const reasons: string[] = [];
  if (program && !rule) reasons.push('Aturan program studi ini belum dimasukkan ke simulasi awal.');
  if (rule && learning === 'smart_learning' && !rule.smart) reasons.push('Smart Learning belum tersedia untuk program studi ini.');
  if (rule && classType === 'employee' && !rule.employee) reasons.push('Kelas Karyawan belum tersedia untuk program studi ini.');
  if (classType === 'employee' && working === 'no') reasons.push('Kelas Karyawan mensyaratkan calon mahasiswa sudah bekerja.');
  if (rule && rpl === 'yes' && !rule.rpl) reasons.push('RPL belum tersedia untuk program studi ini.');
  if (funding === 'kip' && (program?.degree !== 'S1' || !rule?.kip || learning !== 'offline' || classType !== 'regular' || rpl !== 'no')) reasons.push('KIP pada aturan awal hanya untuk S1, tatap muka, kelas reguler, dan Non-RPL pada prodi yang membuka KIP.');
  if (program?.degree === 'S2' && rpl === 'no') reasons.push('Jalur seleksi S2 masih menunggu ketetapan admisi.');
  const valid = Boolean(program && rule && reasons.length === 0);

  return <>
    <section className="pmb-section pmb-guide" id="informasi"><div className="pmb-heading"><span>KENALI PMB UTDI</span><h2>Informasi penting sebelum memilih.</h2><p>Mulai dari jadwal, jalur, syarat, dan biaya. Informasi yang belum ditetapkan ditandai agar calon tidak salah memahami simulasi.</p></div>
      <div className="pmb-info-grid">
        <article><span>01 / JADWAL</span><h3>Kapan pendaftaran dibuka?</h3><p>Jadwal dan gelombang PMB 2027 belum diterbitkan. Tanggal resmi akan tampil di sini setelah ditetapkan admisi.</p><a href="#simulasi">Coba pilihan jalur ↗</a></article>
        <article><span>02 / BIAYA</span><h3>Berapa yang perlu disiapkan?</h3><p>Biaya pendaftaran dan estimasi semester pertama akan tampil berdampingan untuk setiap skema. Tarif 2027 belum diterbitkan.</p><a href="#biaya">Lihat format rincian ↗</a></article>
        <article><span>03 / SYARAT</span><h3>Apa syarat awalnya?</h3><p>Kelas Karyawan mensyaratkan calon sudah bekerja. RPL memerlukan dokumen riwayat pendidikan. Syarat akhir tiap jalur mengikuti ketentuan admisi.</p><a href="#simulasi">Periksa kecocokan ↗</a></article>
        <article><span>04 / JALUR</span><h3>Jalur apa saja?</h3><p>Rancangan awal mencakup Raport, Prestasi, UTBK, Tes/Seleksi, RPL, dan pembiayaan KIP. Ketersediaannya dapat berbeda antar prodi.</p><a href="#simulasi">Jelajahi kombinasi ↗</a></article>
      </div>
    </section>
    <section className="pmb-section pmb-simulator" id="simulasi"><div className="pmb-heading"><span>SIMULASI TANPA AKUN</span><h2>Coba skema yang sesuai.</h2><p>Ubah pilihan di bawah untuk melihat kecocokan awal. Hasil biaya akan mengikuti tarif resmi saat konfigurasi PMB diterbitkan.</p></div>
      <div className="pmb-sim-layout"><div className="pmb-sim-form">
        <label>Program studi<select value={programId} onChange={event => onProgramChange(event.target.value)}><option value="">Pilih program studi</option>{programs.map(item => <option key={item.id} value={item.id}>{item.degree} {item.name}</option>)}</select></label>
        <label>Cara belajar<select value={learning} onChange={event => setLearning(event.target.value)}><option value="offline">Tatap muka</option><option value="smart_learning">Smart Learning</option></select></label>
        <label>Kelas<select value={classType} onChange={event => setClassType(event.target.value)}><option value="regular">Reguler</option><option value="employee">Karyawan</option></select></label>
        {classType === 'employee' && <label>Sudah bekerja?<select value={working} onChange={event => setWorking(event.target.value)}><option value="no">Belum</option><option value="yes">Sudah</option></select></label>}
        <label>Rekognisi<select value={rpl} onChange={event => setRpl(event.target.value)}><option value="no">Non-RPL</option><option value="yes">RPL</option></select></label>
        {rpl === 'no' && <label>Jalur seleksi<select value={selection} onChange={event => setSelection(event.target.value)}><option value="raport">Raport</option><option value="prestasi">Prestasi</option><option value="utbk">UTBK</option><option value="tes">Tes/Seleksi</option></select></label>}
        <label>Pembiayaan<select value={funding} onChange={event => setFunding(event.target.value)}><option value="self">Mandiri / Non-KIP</option><option value="kip">KIP</option></select></label>
        <label>Cara pembayaran<select value={payment} onChange={event => setPayment(event.target.value)}><option value="monthly">Bulanan</option><option value="semester">Semesteran</option></select></label>
      </div><aside className="pmb-sim-result" aria-live="polite"><span>HASIL SIMULASI AWAL</span><h3>{!program ? 'Pilih prodi untuk mulai.' : valid ? 'Kombinasi awal sesuai.' : 'Perlu menyesuaikan pilihan.'}</h3>{program && <p>{program.degree} {program.name} · {payment === 'monthly' ? 'Bulanan' : 'Semesteran'}</p>}{reasons.length > 0 && <ul>{reasons.map(reason => <li key={reason}>{reason}</li>)}</ul>}{valid && <p>Aturan ini masih berupa rancangan awal. Ketersediaan periode dan verifikasi dokumen akan diperiksa lagi saat pendaftaran dibuka.</p>}<div className="pmb-sim-fee"><small>Biaya pendaftaran 2027</small><strong>Belum ditetapkan</strong><small>Estimasi semester pertama</small><strong>Menunggu tarif resmi</strong></div><a href="#pilihan">Lihat penawaran aktif ↗</a></aside></div>
    </section>
  </>;
}
