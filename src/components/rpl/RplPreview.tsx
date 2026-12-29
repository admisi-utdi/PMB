'use client';

import {useEffect, useRef, useState, type FormEvent} from 'react';
import {RingkasanSks, RplAssessmentForm} from './RplAssessmentForm';
import {RplCatalogForm} from './RplCatalogForm';
import {labelTahap, persyaratanRpl, prodiRpl, tarifSimulasi, type Berkas, type Dasar, type Hasil, type Kategori, type ProdiRpl, type StatusBerkas, type Tahap} from './model';
import {isiTranskrip, kolomTranskrip} from './transkrip';
import styles from './RplPreview.module.css';

const jenisBerkas = Object.fromEntries(persyaratanRpl.map(([kode, nama]) => [kode, nama]));
const format = '.pdf,.jpg,.jpeg,.png';
const nomorSimulasi = 'SIM-RPL-001';
const statusBerkas: {kode: StatusBerkas; nama: string}[] = [
  {kode: 'menunggu', nama: 'Menunggu pemeriksaan'}, {kode: 'sesuai', nama: 'Sesuai'}, {kode: 'perbaiki', nama: 'Perlu perbaikan'},
];
type PeranPratinjau = 'admisi' | 'kaprodi' | 'calon';

function Biodata() {
  return <div className={styles.grid}>
    <label>Nama lengkap<input required name="nama" maxLength={150} autoComplete="off"/></label>
    <label>Email akun<input required name="email" type="email" autoComplete="off"/></label>
    <label>NIK simulasi (opsional)<input name="nik" inputMode="numeric" pattern="[0-9]{16}" maxLength={16} autoComplete="off"/></label>
    <label>Tempat lahir<input name="tempat_lahir"/></label>
    <label>Tanggal lahir<input type="date" name="tanggal_lahir"/></label>
    <label>Jenis kelamin<select name="jenis_kelamin"><option value="">Pilih</option><option>Laki-laki</option><option>Perempuan</option></select></label>
    <label>Status perkawinan<select name="status_perkawinan"><option value="">Pilih</option><option>Belum kawin</option><option>Kawin</option><option>Cerai hidup</option><option>Cerai mati</option></select></label>
    <label>Kebangsaan<input name="kebangsaan"/></label>
    <label>Kode pos<input name="kode_pos" inputMode="numeric"/></label>
    <label className={styles.full}>Alamat sesuai KTP<textarea rows={2} name="alamat_ktp"/></label>
    <label>WhatsApp<input type="tel" name="whatsapp"/></label>
    <label>Telepon rumah<input type="tel" name="telepon_rumah"/></label>
    <label>Telepon kantor<input type="tel" name="telepon_kantor"/></label>
    <label>Pendidikan terakhir<input name="pendidikan_terakhir"/></label>
    <label>Nama perguruan tinggi atau sekolah asal<input name="institusi_asal"/></label>
    <label>Program studi asal<input name="prodi_asal"/></label>
    <label>Tahun lulus<input type="number" name="tahun_lulus" min="1900" step="1"/></label>
    <label>Instansi pekerjaan<input name="instansi_pekerjaan"/></label>
  </div>;
}

type HasilPratinjau = Hasil & {transkrip: {url: string; nama: string}};

function TautanTranskrip({transkrip}: {transkrip: HasilPratinjau['transkrip']}) {
  return <div className={styles.actions}>
    <a className={`${styles.fileLink} ${styles.primary}`} href={transkrip.url} target="_blank" rel="noopener noreferrer">Buka PDF</a>
    <a className={styles.fileLink} href={transkrip.url} download={transkrip.nama}>Unduh PDF</a>
  </div>;
}

function RincianHasil({hasil, internal = false}: {hasil: HasilPratinjau; internal?: boolean}) {
  const transkrip = isiTranskrip(hasil);
  return <>
    <p><strong>Hasil asesmen versi {hasil.versi}</strong></p>
    <RingkasanSks hasil={hasil}/>
    <p>IPK hasil penyetaraan · {transkrip.ipk}</p>
    <p>{hasil.komentar}</p>
    {internal && hasil.dokumen.length > 0 && <p>Dokumen asesmen · {hasil.dokumen.join(', ')}</p>}
    {internal && hasil.wawancara && <p>Wawancara · {[hasil.wawancara.jadwal.replace('T', ' '), hasil.wawancara.tautan, hasil.wawancara.catatan].filter(Boolean).join(' · ')}</p>}
    <TautanTranskrip transkrip={hasil.transkrip}/>
    <details className={styles.block}><summary>Pratinjau isi transkrip</summary>
      <div className={styles.table} tabIndex={0} role="region" aria-label="Rincian hasil penyetaraan mata kuliah">
        <table><thead><tr>{kolomTranskrip.map(judul => <th scope="col" key={judul}>{judul}</th>)}</tr></thead>
          <tbody>{transkrip.baris.map(([kode, ...nilai]) => <tr key={kode}>
            <th scope="row">{kode}</th>{nilai.map((item, indeks) => <td key={indeks}>{item}</td>)}
          </tr>)}</tbody></table>
      </div>
    </details>
  </>;
}

function RiwayatTranskrip({hasil}: {hasil: HasilPratinjau[]}) {
  if (hasil.length < 2) return null;
  return <details className={styles.block}><summary>Transkrip versi sebelumnya</summary>
    <ul>{hasil.slice(0, -1).map(item => <li key={item.versi}>
      <a href={item.transkrip.url} target="_blank" rel="noopener noreferrer">Buka PDF versi {item.versi}</a>
    </li>)}</ul>
  </details>;
}

export function RplPreview({peranAwal = 'calon'}: {peranAwal?: PeranPratinjau}) {
  const [peran, setPeran] = useState(peranAwal);
  const [daftarProdi, setDaftarProdi] = useState(prodiRpl);
  const [kodeProdi, setKodeProdi] = useState(prodiRpl[0].kode);
  const [prodiAsesmen, setProdiAsesmen] = useState<ProdiRpl | null>(null);
  const [namaCalon, setNamaCalon] = useState('');
  const [nik, setNik] = useState('');
  const [capWaktu, setCapWaktu] = useState('');
  const [dasar, setDasar] = useState<Dasar>('transfer');
  const [tahap, setTahap] = useState<Tahap>('draf');
  const [berkas, setBerkas] = useState<Record<string, Berkas>>({});
  const [lunas, setLunas] = useState(false);
  const [asal, setAsal] = useState<Kategori>('non_utdi');
  const [buktiAsal, setBuktiAsal] = useState('');
  const [catatanAsal, setCatatanAsal] = useState('');
  const [tarif, setTarif] = useState({utdi: tarifSimulasi('S1', 'utdi'), non_utdi: tarifSimulasi('S1', 'non_utdi'), s2: tarifSimulasi('S2', 'utdi')});
  const [hasil, setHasil] = useState<HasilPratinjau[]>([]);
  const [membuatPdf, setMembuatPdf] = useState(false);
  const pdfBerjalan = useRef(false);
  const urlPdf = useRef(new Set<string>());
  useEffect(() => {
    const url = urlPdf.current;
    return () => { url.forEach(alamat => URL.revokeObjectURL(alamat)); url.clear(); };
  }, []);
  const [alasan, setAlasan] = useState('');
  const [susulan, setSusulan] = useState<string[]>([]);
  const [susulanDiperiksa, setSusulanDiperiksa] = useState(false);
  const [galat, setGalat] = useState('');
  const prodi = daftarProdi.find(item => item.kode === kodeProdi)!;
  const terbaru = hasil.at(-1);
  const buatDaftar = tahap === 'draf' || tahap === 'revisi';
  const rincianDikirim = tahap === 'tanggapan' || tahap === 'peninjauan' || tahap === 'setuju';
  const tarifAktif = tarif[prodi.jenjang === 'S2' ? 's2' : asal];
  const dokumen = Object.entries(berkas);
  const sudahDiperiksa = dokumen.every(([, item]) => item.status !== 'menunggu');
  const adaRevisi = dokumen.some(([, item]) => item.status === 'perbaiki');

  function gantiPeran(role: typeof peran) {
    setPeran(role);
    setGalat('');
  }

  function pilihBerkas(jenis: string, file: File | undefined) {
    if (!file) return;
    setBerkas(data => ({...data, [jenis]: {nama: file.name, status: 'menunggu', catatan: ''}}));
  }

  function ubahBerkas(jenis: string, patch: Partial<Berkas>) {
    setBerkas(data => ({...data, [jenis]: {...data[jenis], ...patch}}));
  }

  function kirimPengajuan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const transfer = dasar !== 'perolehan';
    if (!berkas.A1 || (transfer && !berkas.A2)) {
      setGalat(transfer ? 'Pilih ijazah A1 dan transkrip A2.' : 'Pilih ijazah A1.');
      return;
    }
    if (adaRevisi) {setGalat('Ganti semua berkas yang diminta untuk diperbaiki.'); return;}
    const isian = new FormData(event.currentTarget);
    setNamaCalon(String(isian.get('nama')).trim());
    setNik(String(isian.get('nik') ?? ''));
    setCapWaktu(new Intl.DateTimeFormat('id-ID', {dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta'}).format());
    setTahap('verifikasi');
    setGalat('');
  }

  function selesaikanPemeriksaan() {
    if (!sudahDiperiksa) return;
    if (adaRevisi) {
      if (dokumen.some(([, item]) => item.status === 'perbaiki' && !item.catatan.trim())) {
        setGalat('Isi catatan pada setiap berkas yang perlu diperbaiki.');
        return;
      }
      setTahap('revisi');
    } else {
      if (!lunas) {setGalat('Tandai biaya daftar lunas pada simulasi sebelum meneruskan.'); return;}
      if (asal === 'utdi' && (!buktiAsal || berkas[buktiAsal]?.status !== 'sesuai' || !catatanAsal.trim())) {
        setGalat('Pilih bukti UTDI yang sesuai dan isi alasan penetapan.');
        return;
      }
      setProdiAsesmen(prodi);
      setTahap('asesmen');
    }
    setGalat('');
  }

  function tanggapi(setuju: boolean) {
    if (!terbaru) return;
    if (!setuju && !alasan.trim()) {setGalat('Jelaskan alasan pengajuan peninjauan.'); return;}
    setHasil(data => data.map(item => item.versi === terbaru.versi ? {...item, tanggapan: {setuju, alasan: alasan.trim(), berkas: susulan}} : item));
    setTahap(setuju ? 'setuju' : 'peninjauan');
    setAlasan('');
    setSusulan([]);
    setSusulanDiperiksa(false);
    setGalat('');
  }

  async function simpanAsesmen(data: Hasil) {
    if (pdfBerjalan.current || tahap !== 'asesmen' || !prodiAsesmen) return;
    pdfBerjalan.current = true;
    setMembuatPdf(true);
    setGalat('');
    try {
      const {buatPdfTranskripRpl} = await import('./pdf-transkrip');
      const bytes = await buatPdfTranskripRpl({
        nama: namaCalon, nik, nomor: nomorSimulasi,
        prodi: `${prodiAsesmen.jenjang} ${prodiAsesmen.nama}`, periode: 'Simulasi PMB',
      }, data, new Date());
      const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], {type: 'application/pdf'}));
      urlPdf.current.add(url);
      const namaFile = (namaCalon.replace(/[\\/:*?"<>|\x00-\x1F]+/g, '-').trim() || 'Calon').slice(0, 100);
      setHasil(items => [...items, {...data, transkrip: {url, nama: `${nomorSimulasi}_${namaFile}_Transkrip Sementara SiReKa_v${data.versi}.pdf`}}]);
      setTahap('hasil');
    } catch (error) {
      const encoding = error instanceof Error && error.message.includes('WinAnsi');
      setGalat(encoding ? 'Ada karakter yang belum tersedia pada font PDF simulasi. Periksa nama, asal mata kuliah, dan komentar.' : 'PDF Transkrip Sementara gagal dibuat. Hasil masih berupa draf. Silakan coba lagi.');
    } finally {
      pdfBerjalan.current = false;
      setMembuatPdf(false);
    }
  }

  return <main className={styles.page}>
    <span className={styles.label}>PMB UTDI · Pratinjau internal</span>
    <h1>Pratinjau modul RPL</h1>
    <p className={styles.intro}>Jalur asesmen RPL belum terhubung ke PMB. Gunakan data dan berkas contoh. Isian hanya tersimpan di halaman ini dan hilang saat dimuat ulang.</p>
    <div className={styles.tabs} role="group" aria-label="Peran pratinjau">
      {(['calon', 'admisi', 'kaprodi'] as const).map(role => <button type="button" key={role} aria-pressed={role === peran} onClick={() => gantiPeran(role)}>{role === 'calon' ? 'Calon' : role === 'admisi' ? 'Admisi' : 'Kaprodi'}</button>)}
    </div>
    <p role="status"><strong>{labelTahap[tahap]}</strong>{capWaktu && ` · ${nomorSimulasi} · ${capWaktu} WIB`}</p>
    {galat && <p role="alert" className={styles.alert}>{galat}</p>}

    <section className={styles.panel} hidden={peran !== 'calon'} aria-label="Formulir calon RPL">
      <h2>Pengajuan calon</h2>
      <form onSubmit={kirimPengajuan}>
        <fieldset className={styles.block} disabled={!buatDaftar}><legend>Pilihan dan data calon</legend>
          <div className={styles.grid}>
            <label>Program studi tujuan<select disabled={tahap !== 'draf'} value={kodeProdi} onChange={e => setKodeProdi(e.target.value)}>
              {daftarProdi.map(item => <option key={item.kode} value={item.kode}>{item.jenjang} {item.nama}</option>)}
            </select></label>
            <label>Dasar rekognisi<select disabled={tahap !== 'draf'} value={dasar} onChange={e => setDasar(e.target.value as Dasar)}>
              <option value="transfer">Transfer SKS</option><option value="perolehan">Perolehan SKS dari pengalaman kerja</option><option value="keduanya">Transfer dan perolehan SKS</option>
            </select></label>
          </div>
          <Biodata/>
        </fieldset>
        <fieldset className={styles.block} disabled={!buatDaftar}><legend>Berkas pengajuan</legend>
          <div className={styles.grid}>{persyaratanRpl.map(([jenis, nama, petunjuk]) => <label key={jenis}>
            {jenis === 'pas_foto' ? nama : `${jenis}. ${nama}`}
            <input type="file" accept={jenis === 'pas_foto' ? '.jpg,.jpeg,.png' : format} onChange={e => pilihBerkas(jenis, e.target.files?.[0])}/>
            <small>{berkas[jenis]?.nama ?? petunjuk}</small>
            {berkas[jenis]?.status === 'perbaiki' && <span className={styles.alert}>{berkas[jenis].catatan}</span>}
          </label>)}</div>
          {buatDaftar && <button type="submit" className={styles.primary}>Kirim pengajuan simulasi</button>}
        </fieldset>
      </form>
      {rincianDikirim && terbaru && <section className={styles.block} aria-label="Tanggapan hasil RPL">
        <RincianHasil hasil={terbaru}/>
        {tahap === 'tanggapan' && <>
          <div className={styles.grid}>
            <label>Alasan peninjauan<textarea rows={3} value={alasan} onChange={e => setAlasan(e.target.value)}/></label>
            <label>Bukti susulan<input type="file" multiple accept={format} onChange={e => setSusulan(Array.from(e.target.files ?? [], file => file.name))}/></label>
          </div>
          <div className={styles.actions}><button type="button" onClick={() => tanggapi(false)}>Ajukan peninjauan</button><button type="button" className={styles.primary} onClick={() => tanggapi(true)}>Setujui hasil</button></div>
        </>}
      </section>}
    </section>

    <section className={styles.panel} hidden={peran !== 'admisi'} aria-label="Formulir Admisi RPL">
      <h2>Pemeriksaan Admisi</h2>
      <RplCatalogForm daftar={daftarProdi} ubah={setDaftarProdi}/>
      <details className={styles.block}>
        <summary>Tarif Anvullen simulasi</summary>
        <p className={styles.intro}>Tarif paket produksi tetap dikelola melalui Paket Jalur PMB.</p>
        <div className={styles.grid}>{([['utdi','S1 UTDI'], ['non_utdi','S1 Non-UTDI'], ['s2','S2']] as const).map(([id, nama]) => <label key={id}>{nama} · rupiah per SKS
          <input type="number" min="0" max="2147483647" step="1" value={tarif[id]} onChange={e => {const nilai = Number(e.target.value);if (Number.isInteger(nilai) && nilai >= 0 && nilai <= 2147483647) setTarif(old => ({...old, [id]: nilai}));}}/>
        </label>)}</div>
      </details>
      {tahap === 'draf' && <p>Antrean akan menampilkan pengajuan setelah dikirim dari formulir Calon.</p>}
      {tahap !== 'draf' && <p>{namaCalon} · {prodi.jenjang} {prodi.nama}</p>}
      {tahap === 'verifikasi' && <>
        <label className={styles.check}><input type="checkbox" checked={lunas} onChange={e => setLunas(e.target.checked)}/>Simulasikan biaya daftar lunas</label>
        <div className={styles.list}>{dokumen.map(([jenis, item]) => <article key={jenis}>
          <h3>{jenis === 'pas_foto' ? jenisBerkas[jenis] : `${jenis}. ${jenisBerkas[jenis]}`}</h3><p>{item.nama}</p>
          <div className={styles.grid}>
            <label>Status berkas<select value={item.status} onChange={e => ubahBerkas(jenis, {status: e.target.value as StatusBerkas})}>
              {statusBerkas.map(status => <option key={status.kode} value={status.kode}>{status.nama}</option>)}
            </select></label>
            <label>Catatan pemeriksaan<input value={item.catatan} onChange={e => ubahBerkas(jenis, {catatan: e.target.value})}/></label>
          </div>
        </article>)}</div>
        <div className={styles.grid}>
          <label>Kategori RPL<select value={asal} onChange={e => setAsal(e.target.value as Kategori)}><option value="non_utdi">Non-UTDI</option><option value="utdi">UTDI</option></select></label>
          {asal === 'utdi' && <>
            <label>Bukti UTDI<select value={buktiAsal} onChange={e => setBuktiAsal(e.target.value)}><option value="">Pilih bukti</option>
              {dokumen.filter(([id, item]) => id !== 'pas_foto' && item.status === 'sesuai').map(([id, item]) => <option key={id} value={id}>{id} · {item.nama}</option>)}
            </select></label>
            <label className={styles.full}>Alasan penetapan UTDI<textarea rows={2} value={catatanAsal} onChange={e => setCatatanAsal(e.target.value)}/></label>
          </>}
        </div>
        <button type="button" className={styles.primary} disabled={!sudahDiperiksa} onClick={selesaikanPemeriksaan}>{adaRevisi ? 'Minta perbaikan' : 'Teruskan ke Kaprodi'}</button>
      </>}
      {terbaru && <RincianHasil hasil={terbaru} internal/>}
      <RiwayatTranskrip hasil={hasil}/>
      {tahap === 'hasil' && <button type="button" className={styles.primary} onClick={() => setTahap('tanggapan')}>Sampaikan hasil ke calon</button>}
      {tahap === 'peninjauan' && terbaru?.tanggapan && <section className={styles.block}>
        <h3>Permintaan peninjauan</h3><p>{terbaru.tanggapan.alasan}</p>
        {terbaru.tanggapan.berkas.length > 0 && <>
          <p>Bukti susulan · {terbaru.tanggapan.berkas.join(', ')}</p>
          <label className={styles.check}><input type="checkbox" checked={susulanDiperiksa} onChange={e => setSusulanDiperiksa(e.target.checked)}/>Bukti susulan sudah diperiksa</label>
        </>}
        <button type="button" disabled={terbaru.tanggapan.berkas.length > 0 && !susulanDiperiksa} onClick={() => {
          if (!terbaru.tanggapan) return;
          const berkasTambahan = Object.fromEntries(terbaru.tanggapan.berkas.map((nama, i) => [`Susulan versi ${terbaru.versi}-${i + 1}`, {nama, status: 'sesuai' as const, catatan: 'Diteruskan Admisi dalam simulasi'}]));
          setBerkas(data => ({...data, ...berkasTambahan}));
          setTahap('asesmen');
        }}>Teruskan peninjauan ke Kaprodi</button>
      </section>}
      {tahap === 'setuju' && <p role="status">Versi {terbaru?.versi} disetujui. Penetapan diterima dan tagihan PMB tersedia saat integrasi diaktifkan.</p>}
    </section>

    <section className={styles.panel} hidden={peran !== 'kaprodi'} aria-label="Formulir Kaprodi RPL">
      <h2>Asesmen Kaprodi</h2>
      {prodiAsesmen ? <RplAssessmentForm prodi={prodiAsesmen} berkas={berkas} tarif={tarifAktif} versi={hasil.length + 1}
        terkunci={tahap !== 'asesmen' || membuatPdf} membuatPdf={membuatPdf} selesai={data => void simpanAsesmen(data)}/>
        : <p>Pengajuan muncul setelah Admisi meneruskannya ke prodi tujuan.</p>}
      {terbaru && <section className={styles.block} aria-label="Transkrip hasil asesmen"><RincianHasil hasil={terbaru} internal/>
        <RiwayatTranskrip hasil={hasil}/></section>}
    </section>
  </main>;
}
