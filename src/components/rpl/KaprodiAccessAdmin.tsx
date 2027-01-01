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

  useEffect(() => {void db.from('program_studi').select('kode,nama').order('nama').then(({data}) => {
    const rows = (data ?? []) as Prodi[]; setProdi(rows); setKodeProdi(rows[0]?.kode ?? '');
  });}, [db]);
  useEffect(() => {let hidup = true; void db.rpc('daftar_pengguna_pmb', {p_cari: cari.trim(), p_halaman: 0})
    .then(({data, error}) => {if (!hidup) return; if (error) {setGalat('Daftar akun belum tersedia.'); return;}
      setAkun((data?.pengguna ?? []) as Akun[]);}); return () => {hidup = false;};}, [db, cari]);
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

  async function tetapkanPengelola(){
    if(!pilihan||alasan.trim().length<5||sibuk)return;
    setSibuk(true);setGalat('');setPesan('');
    const {error}=await db.rpc('rpl_tetapkan_pengelola',{p_pengguna:pilihan,p_alasan:alasan.trim()});
    if(error)setGalat(error.message);else{setPesan('Pengelola RPL ditetapkan.');setAlasan('');}
    setSibuk(false);
  }


  return <section className="v2-panel"><h2>Akun dan penugasan Kaprodi</h2>
    <p>Setelah Kaprodi membuat akun melalui formulir PMB, pilih akun di sini. Setiap penugasan hanya memberi akses ke prodi yang dipilih; Kaprodi wajib memakai autentikator.</p>
    {galat && <p role="alert" className="v2-error">{galat}</p>}
    {pesan && <p role="status" className="v2-info">{pesan}</p>}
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
    <button type="button" disabled={sibuk||!pilihan||alasan.trim().length<5}
      onClick={()=>void tetapkanPengelola()}>Tetapkan sebagai Pengelola RPL</button>
    {!!akses.length && <div><h3>Penugasan akun ini</h3><ul>{akses.map(item => <li key={item.kode_prodi}>
      {item.nama_prodi} · {item.aktif ? 'Aktif' : 'Nonaktif'}{' '}
      {item.aktif && <button type="button" disabled={sibuk || alasan.trim().length < 5}
        onClick={() => void simpan(true, item.kode_prodi)}>Cabut akses</button>}
    </li>)}</ul></div>}
  </section>;
}

