'use client';

import {useCallback, useEffect, useMemo, useState} from 'react';
import {createPmbClient} from '@/lib/supabase';

type Berkas = {id: string; jenis: string; kategori: string; versi: number; nama: string; status: string; catatan: string | null};
type Detail = {berkas: Berkas[]};
type Kurikulum = {id: string; nama_versi: string; sks_dasar: number};

export function RplAdminReview({id, status, prodi, nimUrl, onChange}: {id: string; status: string; prodi: string; nimUrl: string; onChange: () => Promise<void>}) {
  const db = useMemo(createPmbClient, []);
  const [berkas, setBerkas] = useState<Berkas[]>([]);
  const [kurikulum, setKurikulum] = useState<Kurikulum[]>([]);
  const [kurikulumId, setKurikulumId] = useState('');
  const [catatan, setCatatan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState('');
  const [galat, setGalat] = useState('');
  const muat = useCallback(async () => {
    const [d, k] = await Promise.all([
      db.rpc('rpl_detail_pengajuan', {p_pengajuan: id}),
      db.rpc('rpl_daftar_kurikulum', {p_prodi: prodi}),
    ]);
    if (d.error || !d.data) {setGalat('Detail pengajuan belum dapat dibuka.'); return;}
    setBerkas((d.data as Detail).berkas ?? []);
    if (!k.error) {const rows = (Array.isArray(k.data) ? k.data : []) as Kurikulum[];
      setKurikulum(rows); setKurikulumId(old => rows.some(row => row.id === old) ? old : rows[0]?.id ?? '');}
  }, [db, id, prodi]);
  useEffect(() => {void muat();}, [muat, status]);
  async function lakukan(nama: string, args: Record<string, unknown>, sukses: string) {
    setSibuk(true); setGalat(''); setPesan('');
    try {const {error} = await db.rpc(nama, args); if (error) throw error;
      setPesan(sukses); await muat(); await onChange();}
    catch (error) {setGalat(error instanceof Error ? error.message : 'Tindakan gagal.');}
    finally {setSibuk(false);}
  }
  async function unduh(berkasId: string) {
    const {data: {session}} = await db.auth.getSession();
    if (!session) {setGalat('Silakan masuk kembali.'); return;}
    const response = await fetch(`/api/rpl/berkas?id=${encodeURIComponent(berkasId)}`,
      {headers: {Authorization: `Bearer ${session.access_token}`}, cache: 'no-store'});
    if (!response.ok) {setGalat('Berkas belum dapat dibuka.'); return;}
    const url = URL.createObjectURL(await response.blob()); window.open(url, '_blank', 'noopener,noreferrer');
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  const terbaru = berkas.filter(b => !berkas.some(x => x.kategori === b.kategori && x.jenis === b.jenis && x.versi > b.versi));
  return <section className="v2-panel"><h2>Pemeriksaan Admisi dan registrasi</h2>
    {galat && <p role="alert" className="v2-error">{galat}</p>}{pesan && <p role="status" className="v2-info">{pesan}</p>}
    {status === 'validasi_biaya_pendaftaran' && <button type="button" disabled={sibuk} onClick={() => void lakukan(
      'rpl_lanjut_tahap', {p_pengajuan: id, p_tindakan: 'validasi_biaya', p_catatan: null},
      'Pembayaran pendaftaran terverifikasi.')}>Validasi biaya pendaftaran</button>}
    {status === 'verifikasi_berkas' && <div>
      <label>Kurikulum terbit <select value={kurikulumId} onChange={e => setKurikulumId(e.target.value)}>
        {kurikulum.map(k => <option key={k.id} value={k.id}>{k.nama_versi} · {k.sks_dasar} SKS</option>)}
      </select></label>
      <button type="button" disabled={sibuk || !kurikulumId} onClick={() => void lakukan('rpl_tetapkan_kurikulum',
        {p_pengajuan: id, p_kurikulum: kurikulumId}, 'Kurikulum ditetapkan.')}>Tetapkan kurikulum</button>
      <label>Catatan perbaikan <textarea value={catatan} onChange={e => setCatatan(e.target.value)}/></label>
      <button type="button" disabled={sibuk || !catatan.trim()} onClick={() => void lakukan('rpl_lanjut_tahap',
        {p_pengajuan: id, p_tindakan: 'minta_perbaikan', p_catatan: catatan.trim()}, 'Perbaikan diminta.')}>Minta perbaikan</button>
      <button type="button" disabled={sibuk} onClick={() => void lakukan('rpl_lanjut_tahap',
        {p_pengajuan: id, p_tindakan: 'teruskan_asesmen', p_catatan: null}, 'Pengajuan diteruskan ke Kaprodi.')}>Teruskan ke Kaprodi</button>
    </div>}
    {status === 'peninjauan' && <div><label>Catatan perbaikan bukti susulan
      <textarea value={catatan} onChange={e => setCatatan(e.target.value)}/></label>
      <button type="button" disabled={sibuk} onClick={() => void lakukan('rpl_lanjut_tahap',
        {p_pengajuan: id, p_tindakan: 'teruskan_peninjauan', p_catatan: null}, 'Peninjauan diteruskan ke Kaprodi.')}>Teruskan peninjauan</button></div>}
    {status === 'disetujui' && <button type="button" disabled={sibuk} onClick={() => void lakukan('rpl_terbitkan_tagihan',
      {p_pengajuan: id}, 'Tagihan registrasi PMB diterbitkan dari hasil RPL.')}>Terbitkan tagihan registrasi</button>}
    {['tagihan_registrasi','lunas'].includes(status) && <button type="button" disabled={sibuk} onClick={() => void lakukan(
      'rpl_sinkron_registrasi', {p_pengajuan: id}, 'Status pembayaran dan NIM disinkronkan.')}>Sinkron pembayaran dan NIM</button>}
    {status === 'lunas' && <p>Jika syarat registrasi PMB lengkap, terbitkan NIM melalui <a href={nimUrl}>halaman NIM</a>, lalu sinkronkan kembali status RPL.</p>}
    {!!terbaru.length && <div><h3>Berkas calon</h3><ul>{terbaru.map(b => <li key={b.id}>
      <button type="button" onClick={() => void unduh(b.id)}>{b.jenis.toUpperCase()} · {b.nama}</button>
      {' · '}{b.status}{b.catatan ? ` · ${b.catatan}` : ''}
      {(status === 'verifikasi_berkas' || status === 'peninjauan' && b.kategori === 'susulan') && <span>{' · '}<button type="button" disabled={sibuk}
        onClick={() => void lakukan('rpl_periksa_berkas', {p_berkas: b.id, p_status: 'sesuai', p_catatan: null},
          'Berkas dinyatakan sesuai.')}>Sesuai</button>{' '}
        <button type="button" disabled={sibuk || !catatan.trim()} onClick={() => void lakukan('rpl_periksa_berkas',
          {p_berkas: b.id, p_status: 'perbaiki', p_catatan: catatan.trim()}, 'Perbaikan berkas dicatat.')}>Perbaiki</button></span>}
    </li>)}</ul></div>}
  </section>;
}
