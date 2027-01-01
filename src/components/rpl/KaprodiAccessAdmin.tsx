'use client';

import {useEffect, useMemo, useState} from 'react';
import {createPmbClient} from '@/lib/supabase';

type Akun = {id: string; nama: string; email: string; peran: string; aktif: boolean};
type Prodi = {kode: string; nama: string};
type Akses = {kode_prodi: string; nama_prodi: string; aktif: boolean};

export function KaprodiAccessAdmin() {
  const db = useMemo(createPmbClient, []);
  const [cari, setCari] = useState('');
  const [akun, setAkun] = useState<Akun[]>([]);
  const [prodi, setProdi] = useState<Prodi[]>([]);
  const [pilihan, setPilihan] = useState('');
  const [kodeProdi, setKodeProdi] = useState('');
  const [akses, setAkses] = useState<Akses[]>([]);
  const [alasan, setAlasan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState('');
  const [galat, setGalat] = useState('');
  const [namaBaru, setNamaBaru] = useState('');
  const [emailBaru, setEmailBaru] = useState('');
  const [ulangAkun, setUlangAkun] = useState(0);

  useEffect(() => {void db.from('program_studi').select('kode,nama').order('nama').then(({data}) => {
    const rows = (data ?? []) as Prodi[]; setProdi(rows); setKodeProdi(rows[0]?.kode ?? '');
  });}, [db]);
  useEffect(() => {let hidup = true; void db.rpc('daftar_pengguna_pmb', {p_cari: cari.trim(), p_halaman: 0})
    .then(({data, error}) => {if (!hidup) return; if (error) {setGalat('Daftar akun belum tersedia.'); return;}
      setAkun((data?.pengguna ?? []) as Akun[]);}); return () => {hidup = false;};}, [db, cari, ulangAkun]);
  useEffect(() => {if (!pilihan) {setAkses([]); return;} let hidup = true;
    void db.rpc('rpl_daftar_akses_kaprodi', {p_pengguna: pilihan}).then(({data}) => {
      if (hidup) setAkses((data ?? []) as Akses[]);
    }); return () => {hidup = false;};}, [db, pilihan, pesan]);

  async function simpan(cabut: boolean, kode = kodeProdi) {
    if (!pilihan || !kode || alasan.trim().length < 5) return;
    setSibuk(true); setGalat(''); setPesan('');
    const nama = cabut ? 'rpl_cabut_akses_kaprodi' : 'rpl_tetapkan_kaprodi';
    const {error} = await db.rpc(nama, {p_pengguna: pilihan, p_prodi: kode, p_alasan: alasan.trim()});
    if (error) setGalat(error.message);
    else {setPesan(cabut ? 'Penugasan prodi dicabut.' : 'Penugasan Kaprodi tersimpan.'); setAlasan('');}
    setSibuk(false);
  }

  async function undang() {
    if (sibuk || namaBaru.trim().length < 3 || !emailBaru.trim()) return;
    setSibuk(true); setGalat(''); setPesan('');
    try {
      const {data: {session}} = await db.auth.getSession();
      if (!session) throw Error('Silakan masuk kembali.');
      const response = await fetch('/api/admin/kaprodi/undang', {
        method: 'POST', headers: {'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}`},
        body: JSON.stringify({nama: namaBaru.trim(), email: emailBaru.trim()}),
      });
      const hasil = await response.json();
      if (!response.ok) throw Error(hasil.pesan ?? 'Undangan belum terkirim.');
      setPesan(hasil.pesan); setNamaBaru(''); setEmailBaru(''); setUlangAkun(n => n + 1);
    } catch (error) {setGalat(error instanceof Error ? error.message : 'Undangan belum terkirim.');}
    finally {setSibuk(false);}
  }

  return <section className="v2-panel"><h2>Akun dan penugasan Kaprodi</h2>
    <p>Undang akun baru atau pilih akun yang sudah ada. Setiap penugasan hanya memberi akses ke prodi yang dipilih; Kaprodi wajib memakai autentikator.</p>
    {galat && <p role="alert" className="v2-error">{galat}</p>}
    {pesan && <p role="status" className="v2-info">{pesan}</p>}
    <div><h3>Undang akun Kaprodi baru</h3>
      <label>Nama Kaprodi <input value={namaBaru} maxLength={150} onChange={e => setNamaBaru(e.target.value)}/></label>
      <label>Email Kaprodi <input type="email" value={emailBaru} maxLength={254} onChange={e => setEmailBaru(e.target.value)}/></label>
      <button type="button" disabled={sibuk || namaBaru.trim().length < 3 || !emailBaru.trim()} onClick={() => void undang()}>Kirim undangan akun</button>
      <p>Setelah undangan dikirim, tetapkan akun pada prodi di bawah. Penerima mengatur kata sandi melalui tautan email.</p>
    </div>
    <label>Cari akun <input value={cari} onChange={e => setCari(e.target.value)} placeholder="Nama atau email"/></label>
    <label>Akun <select value={pilihan} onChange={e => setPilihan(e.target.value)}>
      <option value="">Pilih akun</option>{akun.map(item => <option key={item.id} value={item.id}>
        {item.nama || item.email} · {item.peran}{item.aktif ? '' : ' (nonaktif)'}</option>)}
    </select></label>
    <label>Program studi <select value={kodeProdi} onChange={e => setKodeProdi(e.target.value)}>
      {prodi.map(item => <option key={item.kode} value={item.kode}>{item.nama}</option>)}
    </select></label>
    <label>Alasan perubahan <input value={alasan} onChange={e => setAlasan(e.target.value)}/></label>
    <button type="button" disabled={sibuk || !pilihan || !kodeProdi || alasan.trim().length < 5}
      onClick={() => void simpan(false)}>Tetapkan Kaprodi pada prodi</button>
    {!!akses.length && <div><h3>Penugasan akun ini</h3><ul>{akses.map(item => <li key={item.kode_prodi}>
      {item.nama_prodi} · {item.aktif ? 'Aktif' : 'Nonaktif'}{' '}
      {item.aktif && <button type="button" disabled={sibuk || alasan.trim().length < 5}
        onClick={() => void simpan(true, item.kode_prodi)}>Cabut akses</button>}
    </li>)}</ul></div>}
  </section>;
}

