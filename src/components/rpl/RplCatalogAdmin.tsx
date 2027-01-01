'use client';

import {useCallback, useEffect, useMemo, useState, type FormEvent} from 'react';
import {Pencil, Save, X} from 'lucide-react';
import aksi from '@/components/MenuAksi.module.css';
import {useOrbitBusy} from '@/components/OrbitDot';
import {useToast} from '@/components/Toast';
import {createPmbClient} from '@/lib/supabase';
import kontrol from './RplKontrol.module.css';

type MataKuliah = {id: string; kode: string; nama: string; sks: number; semester: number; sifat: string};
type Kurikulum = {id: string; nama: string; sksDasar: number; status: string; sumber: string; mataKuliah: MataKuliah[]};
type Nilai = {huruf: string; bobot: number; aktif: boolean; kategori:string|null; min_nilai:number|null};
const formatBobot=new Intl.NumberFormat('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2});

function TabelKurikulum({kurikulum:k}:{kurikulum:Kurikulum}) {
  const [halaman,setHalaman]=useState(1);
  const totalHalaman=Math.max(1,Math.ceil(k.mataKuliah.length/10));
  const aktif=Math.min(halaman,totalHalaman);
  const awal=(aktif-1)*10;
  return <details className={kontrol.lipat}>
    <summary>{k.nama} · {k.status} · {k.sksDasar} SKS</summary>
    <div className={kontrol.bagian}>
    <p>Sumber: {k.sumber}</p>
    <div className="v2-scroll"><table className={`portal-responsive-table ${kontrol.tabel}`}>
      <thead><tr><th scope="col">No.</th><th scope="col">Kode MK</th><th scope="col">Mata kuliah</th>
        <th scope="col" className={kontrol.angka}>SKS</th><th scope="col" className={kontrol.angka}>Semester</th></tr></thead>
      <tbody>{k.mataKuliah.length===0&&<tr><td colSpan={5}>Belum ada mata kuliah.</td></tr>}
        {k.mataKuliah.slice(awal,awal+10).map((m,i)=><tr key={m.id}>
          <td data-label="No.">{awal+i+1}</td><td data-label="Kode MK">{m.kode}</td>
          <th scope="row" data-label="Mata kuliah">{m.nama}</th><td data-label="SKS">{m.sks}</td>
          <td data-label="Semester">{m.semester}</td></tr>)}</tbody>
    </table></div>
    {totalHalaman>1&&<div className={kontrol.navigasi}>
      <span>{k.mataKuliah.length} mata kuliah · Halaman {aktif} dari {totalHalaman}</span>
      <div className={kontrol.aksi}>
        <button type="button" disabled={aktif===1} onClick={()=>setHalaman(aktif-1)}>Sebelumnya</button>
        <button type="button" disabled={aktif===totalHalaman} onClick={()=>setHalaman(aktif+1)}>Berikutnya</button>
      </div>
    </div>}
    </div>
  </details>;
}

function TabelSkalaNilai({db, sibuk}: {db: ReturnType<typeof createPmbClient>; sibuk: boolean}) {
  const [skala, setSkala] = useState<Nilai[] | null>(null);
  const [galat, setGalat] = useState(false);
  const [edit, setEdit] = useState<string | null>(null);
  const [menyimpan, setMenyimpan] = useOrbitBusy('Menyimpan skala nilai…');
  const toast = useToast();

  const muatUlang = useCallback(async () => {
    setGalat(false);
    try {
      const {data, error} = await db.rpc('rpl_daftar_skala_lengkap');
      if (error) throw error;
      setSkala(Array.isArray(data) ? data : []);
    } catch {
      setSkala(null);
      setGalat(true);
    }
  }, [db]);
  useEffect(() => { void muatUlang(); }, [muatUlang]);

  async function simpan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (menyimpan || sibuk || !edit || !skala?.some(n => n.huruf === edit && n.aktif)) return;
    const data = new FormData(event.currentTarget);
    setMenyimpan(true);
    try {
      // Huruf adalah kunci skala. Hanya kirim kunci baris yang dipilih.
      const {error} = await db.rpc('rpl_simpan_skala_lengkap', {
        p_huruf: edit, p_min_nilai: Number(data.get('minimum')),
        p_kategori: String(data.get('kategori')).trim(), p_bobot: Number(data.get('bobot')),
      });
      if (error) throw error;
      await muatUlang();
      setEdit(null);
      toast('sukses', `Skala nilai ${edit} tersimpan.`);
    } catch {
      toast('galat', 'Perubahan skala nilai belum tersimpan. Periksa isian atau coba lagi.');
    } finally {
      setMenyimpan(false);
    }
  }

  return <details className={kontrol.lipat} open>
    <summary>Skala nilai resmi</summary>
    <div className={kontrol.bagian}>
      <p>Skala berlaku untuk semua prodi RPL. Pilih ikon pensil untuk mengubah nilai minimum (0–100), kategori, atau bobot (0–4).</p>
      <form className="v2-scroll" onSubmit={simpan} onKeyDown={e => {
        if (e.key === 'Escape' && !menyimpan) setEdit(null);
      }}>
        <table className={`portal-responsive-table ${kontrol.tabel} ${kontrol.skala}`} aria-label="Skala nilai resmi RPL">
          <thead><tr><th scope="col">No.</th><th scope="col">Nilai Huruf</th><th scope="col">Nilai Angka (min.)</th>
            <th scope="col">Kategori</th><th scope="col">Bobot</th><th scope="col">Tindakan</th></tr></thead>
          <tbody>{skala?.length ? skala.map((nilai, i) => {
            const {huruf, min_nilai, kategori, bobot, aktif} = nilai;
            const dipilih = edit === huruf;
            return <tr key={huruf}>
              <td data-label="No.">{i + 1}</td>
              <th scope="row" data-label="Nilai Huruf">{huruf}{!aktif && ' (nonaktif)'}</th>
              <td data-label="Nilai Angka (min.)">{dipilih
                ? <input autoFocus required name="minimum" type="number" min="0" max="100" step="0.01"
                    aria-label={`Nilai minimum ${huruf}`} defaultValue={min_nilai ?? ''} disabled={menyimpan}/>
                : min_nilai ?? '—'}</td>
              <td data-label="Kategori">{dipilih
                ? <input required name="kategori" maxLength={60} pattern=".*\S.*"
                    aria-label={`Kategori ${huruf}`} defaultValue={kategori ?? ''} disabled={menyimpan}/>
                : kategori ?? '—'}</td>
              <td data-label="Bobot">{dipilih
                ? <input required name="bobot" type="number" min="0" max="4" step="0.01"
                    aria-label={`Bobot ${huruf}`} defaultValue={bobot} disabled={menyimpan}/>
                : formatBobot.format(bobot)}</td>
              <td className="portal-table-action" data-label="Tindakan">
                <span className={aksi.baris}>
                  {dipilih ? <>
                    <button type="submit" className={aksi.ikon} data-primary="true" title="Simpan"
                      aria-label={`Simpan nilai ${huruf}`} disabled={sibuk || menyimpan}><Save size={17} aria-hidden/></button>
                    <button type="button" className={aksi.ikon} title="Batal" aria-label={`Batal edit nilai ${huruf}`}
                      disabled={menyimpan} onClick={() => setEdit(null)}><X size={17} aria-hidden/></button>
                  </> : <button key="edit" type="button" className={aksi.ikon} title="Edit" aria-label={`Edit nilai ${huruf}`}
                    disabled={sibuk || menyimpan || edit !== null || !aktif} onClick={() => setEdit(huruf)}>
                    <Pencil size={17} aria-hidden/>
                  </button>}
                </span>
              </td>
            </tr>;
          }) : <tr><td colSpan={6} className="portal-table-wide">{galat
            ? <>Skala nilai belum dapat dimuat. <button type="button" onClick={muatUlang}>Coba lagi</button></>
            : skala ? 'Belum ada nilai yang ditetapkan.' : 'Memuat skala nilai…'}</td></tr>}</tbody>
        </table>
      </form>
    </div>
  </details>;
}

export function RplCatalogAdmin() {
  const db = useMemo(createPmbClient, []);
  const [prodi, setProdi] = useState('');
  const [pilihanProdi,setPilihanProdi]=useState<{kode:string;nama:string}[]>([]);
  const [katalog, setKatalog] = useState<Kurikulum[]>([]);
  const [nama, setNama] = useState(''); const [sks, setSks] = useState(''); const [sumber, setSumber] = useState('');
  const [kurikulum, setKurikulum] = useState('');
  const [kodeMk, setKodeMk] = useState(''); const [namaMk, setNamaMk] = useState('');
  const [sksMk, setSksMk] = useState(''); const [semester, setSemester] = useState('');
  const [sibuk, setSibuk] = useOrbitBusy('Menyimpan kurikulum RPL…'); const [pesan, setPesan] = useState(''); const [galat, setGalat] = useState('');
  useEffect(()=>{void db.from('program_studi').select('kode,nama').order('nama').then(({data})=>{
    const rows=(data??[]) as {kode:string;nama:string}[];
    setPilihanProdi(rows);setProdi(current=>current||rows[0]?.kode||'');
  });},[db]);
  async function muat() {
    const {data, error} = await db.rpc('rpl_katalog_kurikulum', {p_prodi: prodi.trim().toUpperCase()});
    if (error) throw error;
    const rows = (Array.isArray(data) ? data : []) as Kurikulum[];
    setKatalog(rows); setKurikulum(old => rows.some(k => k.id === old && k.status === 'rancangan') ? old :
      rows.find(k => k.status === 'rancangan')?.id ?? '');
  }
  async function lakukan(namaRpc: string, args: Record<string, unknown>, sukses: string) {
    setSibuk(true); setGalat(''); setPesan('');
    try {const {error} = await db.rpc(namaRpc, args); if (error) throw error;
      setPesan(sukses);
      await muat();}
    catch (error) {setGalat(error&&typeof error==='object'&&'message' in error?String(error.message):'Perubahan gagal.');}
    finally {setSibuk(false);}
  }
  return <section className="v2-panel"><h2>Katalog kurikulum RPL</h2>
    <p>Isi SKS dasar sesuai beban kelulusan. Total SKS katalog boleh lebih besar jika prodi menyediakan beberapa mata kuliah pilihan.</p>
    {galat && <p role="alert" className="v2-error">{galat}</p>}{pesan && <p role="status" className="v2-info">{pesan}</p>}
    <div className={kontrol.formSatuBaris}><label>Program studi <select value={prodi} disabled={sibuk} onChange={e => {setProdi(e.target.value);setKatalog([]);setKurikulum('');}}>
      {pilihanProdi.map(item=><option key={item.kode} value={item.kode}>{item.nama} · {item.kode}</option>)}
    </select></label>
    <button type="button" disabled={sibuk || !prodi.trim()} onClick={() => void (async () => {
      setSibuk(true);setGalat('');try {await muat();} catch {setGalat('Katalog belum dapat dimuat.');} finally {setSibuk(false);}
    })()}>Muat katalog</button></div>
    <details className={kontrol.lipat}><summary>Buat rancangan kurikulum</summary>
    <div className={`v2-form pendaftaran-awal ${kontrol.form}`}>
      <label>Nama versi <input value={nama} onChange={e => setNama(e.target.value)}/></label>
      <label>SKS dasar <input type="number" min="1" value={sks} onChange={e => setSks(e.target.value)}/></label>
      <label>Sumber resmi <input value={sumber} onChange={e => setSumber(e.target.value)}/></label>
      <button type="button" disabled={sibuk || !prodi || !nama || !sks || !sumber} onClick={() => void lakukan('rpl_buat_kurikulum',
        {p_prodi: prodi, p_nama: nama, p_sks_dasar: Number(sks), p_sumber: sumber}, 'Rancangan kurikulum dibuat.')}>Buat rancangan</button>
    </div></details>
    <details className={kontrol.lipat}><summary>Mata kuliah rancangan</summary>
    <div className={`v2-form pendaftaran-awal ${kontrol.form}`}>
      <label>Rancangan <select value={kurikulum} onChange={e => setKurikulum(e.target.value)}>
        {katalog.filter(k => k.status === 'rancangan').map(k => <option key={k.id} value={k.id}>{k.nama}</option>)}</select></label>
      <label>Kode MK <input value={kodeMk} onChange={e => setKodeMk(e.target.value.toUpperCase())}/></label>
      <label>Nama MK <input value={namaMk} onChange={e => setNamaMk(e.target.value)}/></label>
      <label>SKS <input type="number" min="0" value={sksMk} onChange={e => setSksMk(e.target.value)}/></label>
      <label>Semester <input type="number" min="1" value={semester} onChange={e => setSemester(e.target.value)}/></label>
      <button type="button" disabled={sibuk || !kurikulum || !kodeMk || !namaMk || !sksMk || !semester}
        onClick={() => void lakukan('rpl_simpan_mata_kuliah', {p_kurikulum: kurikulum,p_kode: kodeMk,
          p_nama: namaMk,p_sks: Number(sksMk),p_semester: Number(semester),p_sifat: 'wajib'}, 'Mata kuliah tersimpan.')}>Simpan mata kuliah</button>
      <div className={`${kontrol.lebar} ${kontrol.aksi}`}>
        <button type="button" className="v2-primary" disabled={sibuk || !kurikulum} onClick={() => void lakukan('rpl_terbitkan_kurikulum',
          {p_kurikulum: kurikulum}, 'Kurikulum diterbitkan.')}>Terbitkan kurikulum</button>
      </div>
    </div></details>
    {katalog.map(k=><TabelKurikulum key={k.id} kurikulum={k}/>)}
    <TabelSkalaNilai db={db} sibuk={sibuk}/>
  </section>;
}
