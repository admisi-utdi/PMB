'use client';

import {useState, type FormEvent} from 'react';
import {hitungPenilaian, penilaianKosong, rupiah, skalaNilai, type Berkas, type Hasil, type Penilaian, type ProdiRpl} from './model';
import styles from './RplPreview.module.css';

export function RingkasanSks({hasil}: {hasil: Pick<Hasil, 'sksDasar' | 'sksDiakui' | 'sisaSks' | 'tarif' | 'biaya'>}) {
  return <dl className={styles.numbers}>
    <div><dt>SKS dasar</dt><dd>{hasil.sksDasar}</dd></div>
    <div><dt>SKS diakui</dt><dd>{hasil.sksDiakui}</dd></div>
    <div><dt>Sisa SKS</dt><dd>{hasil.sisaSks >= 0 ? hasil.sisaSks : 'Periksa jumlah SKS'}</dd></div>
    <div><dt>Tarif per SKS</dt><dd>{rupiah(hasil.tarif)}</dd></div>
    <div><dt>Biaya Anvullen</dt><dd>{hasil.sisaSks >= 0 ? rupiah(hasil.biaya) : '—'}</dd></div>
  </dl>;
}

export function RplAssessmentForm({prodi, berkas, terkunci, membuatPdf, tarif, versi, selesai}: {
  prodi: ProdiRpl;
  berkas: Record<string, Berkas>;
  terkunci: boolean;
  membuatPdf: boolean;
  tarif: number;
  versi: number;
  selesai: (hasil: Hasil) => void;
}) {
  const [cari, setCari] = useState('');
  const [kode, setKode] = useState('');
  const [pilihan, setPilihan] = useState<Record<string, Penilaian>>({});
  const [isian, setIsian] = useState<Penilaian>(penilaianKosong);
  const [komentar, setKomentar] = useState('');
  const [dokumen, setDokumen] = useState<string[]>([]);
  const [ubah, setUbah] = useState(false);
  const [pesan, setPesan] = useState('');
  const [galat, setGalat] = useState('');
  const hasil = hitungPenilaian(prodi, pilihan, tarif);
  const daftar = prodi.mataKuliah.filter(mk => `${mk.kode} ${mk.nama}`.toLowerCase().includes(cari.trim().toLowerCase()));
  const dipilih = prodi.mataKuliah.find(mk => mk.kode === kode);
  const bukti = Object.entries(berkas).filter(([, item]) => item.status === 'sesuai');

  function pilih(kodeMk: string) {
    setKode(kodeMk);
    setIsian(pilihan[kodeMk] ?? penilaianKosong);
    setUbah(false);
    setPesan('');
  }

  function ubahIsian(patch: Partial<Penilaian>) {
    setIsian(old => ({...old, ...patch}));
    setUbah(true);
  }

  function simpanMk(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (terkunci || !dipilih) return;
    if (isian.jenis && !isian.mkAsal.trim()) {
      setGalat('Isi mata kuliah asal atau uraian bukti.');
      return;
    }
    setPilihan(old => ({...old, [kode]: isian.jenis ? {...isian, mkAsal: isian.mkAsal.trim()} : {...penilaianKosong, catatan: isian.catatan}}));
    setUbah(false);
    setGalat('');
    setPesan(`${kode} tersimpan dalam simulasi.`);
  }

  function selesaikan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (terkunci || ubah || !komentar.trim() || hasil.sisaSks < 0) return;
    const data = new FormData(event.currentTarget);
    const wawancara = {jadwal: String(data.get('jadwal') ?? ''), tautan: String(data.get('tautan') ?? ''), catatan: String(data.get('catatan') ?? '').trim()};
    selesai({
      ...hasil, versi, dokumen, komentar: komentar.trim(),
      wawancara: Object.values(wawancara).some(Boolean) ? wawancara : undefined,
      daftar: prodi.mataKuliah.map(mataKuliah => ({mataKuliah, penilaian: pilihan[mataKuliah.kode]})),
    });
  }

  return <>
    <p className={styles.intro}>{prodi.jenjang} {prodi.nama} · {prodi.versi} · Hasil versi {versi}</p>
    <RingkasanSks hasil={hasil}/>
    <label>Cari mata kuliah<input type="search" value={cari} onChange={e => setCari(e.target.value)} placeholder="Kode atau nama mata kuliah"/></label>
    <div className={styles.table} role="region" tabIndex={0} aria-label="Daftar mata kuliah untuk asesmen">
      <table><thead><tr><th scope="col">Kode MK</th><th scope="col">Mata kuliah</th><th scope="col">Semester</th><th scope="col">SKS</th><th scope="col">Penilaian</th><th scope="col">Tindakan</th></tr></thead>
        <tbody>{daftar.map(mk => <tr key={mk.kode} data-selected={kode === mk.kode}>
          <th scope="row">{mk.kode}</th><td>{mk.nama}</td><td>{mk.semester}</td><td>{mk.sks}</td>
          <td>{pilihan[mk.kode]?.jenis ? 'Diakui' : pilihan[mk.kode] ? 'Nol SKS' : 'Belum dinilai'}</td>
          <td><button type="button" aria-label={`Buka penilaian ${mk.kode}`} disabled={ubah && kode !== mk.kode} onClick={() => {if (!ubah) pilih(mk.kode);}}>{terkunci ? 'Lihat' : 'Nilai'}</button></td>
        </tr>)}</tbody></table>
      {!daftar.length && <p>Tidak ada mata kuliah yang cocok.</p>}
    </div>
    {dipilih && <form onSubmit={simpanMk}>
      <fieldset className={styles.block} disabled={terkunci}><legend>{dipilih.kode} · {dipilih.nama}</legend>
        <div className={styles.grid}>
          <label>Keputusan<select value={isian.jenis} onChange={e => ubahIsian({jenis: e.target.value as Penilaian['jenis']})}>
            <option value="">Tidak tersetarakan · 0 SKS</option><option value="transfer">Transfer SKS · {dipilih.sks} SKS</option><option value="perolehan">Perolehan SKS · {dipilih.sks} SKS</option>
          </select></label>
          {isian.jenis && <>
            <label>Mata kuliah asal atau uraian bukti<input required maxLength={300} value={isian.mkAsal} onChange={e => ubahIsian({mkAsal: e.target.value})}/></label>
            <label>SKS lama<input required type="number" min="0" step="1" value={isian.sksLama} onChange={e => ubahIsian({sksLama: e.target.value})}/></label>
            <label>Nilai<select required value={isian.nilai} onChange={e => ubahIsian({nilai: e.target.value})}><option value="">Pilih nilai</option>
              {skalaNilai.map(({huruf, bobot}) => <option value={huruf} key={huruf}>{huruf} · bobot {bobot.toLocaleString('id-ID')}</option>)}
            </select></label>
            {bukti.length > 0 && <div className={styles.full}><h3>Berkas pendukung</h3>{bukti.map(([jenis, item]) => <label key={jenis} className={styles.check}>
              <input type="checkbox" checked={isian.bukti.includes(jenis)} onChange={e => ubahIsian({bukti: e.target.checked ? [...isian.bukti, jenis] : isian.bukti.filter(id => id !== jenis)})}/>{jenis} · {item.nama}
            </label>)}</div>}
          </>}
          <label className={styles.full}>Catatan penilaian<textarea value={isian.catatan} rows={2} onChange={e => ubahIsian({catatan: e.target.value})}/></label>
        </div>
        <div className={styles.actions}>
          <button type="submit" className={styles.primary}>Simpan penilaian MK</button>
          {ubah && <button type="button" onClick={() => pilih(kode)}>Batal ubah</button>}
        </div>
      </fieldset>
    </form>}
    {pesan && <p role="status">{pesan}</p>}
    {galat && <p className={styles.alert} role="alert">{galat}</p>}
    <form onSubmit={selesaikan}>
      <fieldset className={styles.block} disabled={terkunci}><legend>Wawancara dan penyelesaian</legend>
        <div className={styles.grid}>
          <label>Jadwal wawancara daring<input name="jadwal" type="datetime-local"/></label>
          <label>Tautan wawancara<input name="tautan" type="url" placeholder="https://…"/></label>
          <label className={styles.full}>Catatan wawancara<textarea name="catatan" rows={2}/></label>
          <label className={styles.full}>Komentar penilai<textarea required maxLength={1500} rows={3} value={komentar} onChange={e => setKomentar(e.target.value)}/></label>
          <label className={styles.full}>Dokumen pendukung asesmen<input type="file" multiple accept="application/pdf,image/jpeg,image/png" onChange={e => setDokumen(Array.from(e.target.files ?? [], file => file.name))}/></label>
        </div>
        <p><small>Selesaikan asesmen untuk membuat PDF Transkrip Sementara dan menyerahkan hasil ke Admisi.</small></p>
        {hasil.sisaSks < 0 && <p className={styles.alert} role="alert">SKS diakui melebihi SKS dasar. Periksa kombinasi mata kuliah.</p>}
        {ubah && <p>Simpan atau batalkan penilaian mata kuliah yang sedang diubah.</p>}
        <button type="submit" className={styles.primary} aria-busy={membuatPdf} disabled={terkunci || ubah || hasil.sisaSks < 0 || !komentar.trim()}>{membuatPdf ? 'Membuat transkrip PDF…' : 'Selesaikan asesmen simulasi'}</button>
      </fieldset>
    </form>
  </>;
}
