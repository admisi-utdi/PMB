'use client';

import {useEffect, useMemo, useState} from 'react';
import {createPmbClient} from '@/lib/supabase';

type Aturan = {kode: string; nama: string; wajib: boolean; aktif: boolean};
export function RplDocRulesAdmin() {
  const db = useMemo(createPmbClient, []);
  const [aturan, setAturan] = useState<Aturan[]>([]);
  const [pesan, setPesan] = useState(''); const [galat, setGalat] = useState(''); const [sibuk, setSibuk] = useState(false);
  async function muat() {const {data, error} = await db.rpc('rpl_daftar_syarat_berkas');
    if (error) {setGalat('Aturan berkas belum tersedia.'); return;}
    setAturan(Array.isArray(data) ? data as Aturan[] : []);}
  useEffect(() => {void muat();}, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function simpan(item: Aturan, wajib: boolean, aktif: boolean) {
    setSibuk(true); setGalat(''); setPesan('');
    const {error} = await db.rpc('rpl_atur_syarat_berkas', {p_kode: item.kode, p_wajib: wajib, p_aktif: aktif});
    if (error) setGalat(error.message); else {setPesan(`Aturan ${item.kode.toUpperCase()} tersimpan.`); await muat();}
    setSibuk(false);
  }
  return <section className="v2-panel"><h2>Aturan berkas A3–A16</h2>
    <p>A1 selalu wajib menurut kasus. A2 wajib untuk transfer SKS. Berkas lainnya dapat diaktifkan dan diwajibkan.</p>
    {galat && <p role="alert" className="v2-error">{galat}</p>}{pesan && <p role="status" className="v2-info">{pesan}</p>}
    <ul>{aturan.filter(item => /^a(?:[3-9]|1[0-6])$/.test(item.kode)).map(item => <li key={item.kode}>
      {item.nama} · {item.aktif ? 'Aktif' : 'Nonaktif'} · {item.wajib ? 'Wajib' : 'Opsional'}{' '}
      <button type="button" disabled={sibuk} onClick={() => void simpan(item, !item.wajib, true)}>
        {item.wajib ? 'Jadikan opsional' : 'Jadikan wajib'}</button>{' '}
      <button type="button" disabled={sibuk} onClick={() => void simpan(item, false, !item.aktif)}>
        {item.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
    </li>)}</ul>
  </section>;
}
