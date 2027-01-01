'use client';

import {useEffect, useMemo, useState} from 'react';
import {useOrbitBusy} from '@/components/OrbitDot';
import {createPmbClient} from '@/lib/supabase';
import kontrol from './RplKontrol.module.css';

type Aturan = {kode: string; nama: string; wajib: boolean; aktif: boolean};
export function RplDocRulesAdmin() {
  const db = useMemo(createPmbClient, []);
  const [aturan, setAturan] = useState<Aturan[]>([]);
  const [pesan, setPesan] = useState(''); const [galat, setGalat] = useState(''); const [sibuk, setSibuk] = useOrbitBusy('Menyimpan aturan berkas RPL…');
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
    <div className="v2-scroll"><table className="portal-responsive-table" aria-label="Aturan berkas RPL">
      <thead><tr><th scope="col">No.</th><th scope="col">Kode</th><th scope="col">Berkas</th>
        <th scope="col">Status</th><th scope="col">Kewajiban</th><th scope="col">Tindakan</th></tr></thead>
      <tbody>{aturan.filter(item => /^a(?:[3-9]|1[0-6])$/.test(item.kode)).map((item,i) => <tr key={item.kode}>
        <td data-label="No.">{i+1}</td><td data-label="Kode">{item.kode.toUpperCase()}</td>
        <th scope="row" data-label="Berkas">{item.nama}</th><td data-label="Status">{item.aktif ? 'Aktif' : 'Nonaktif'}</td>
        <td data-label="Kewajiban">{item.wajib ? 'Wajib' : 'Opsional'}</td>
        <td data-label="Tindakan"><div className={kontrol.aksi}>
          <button type="button" disabled={sibuk} onClick={() => void simpan(item, !item.wajib, true)}>
            {item.wajib ? 'Jadikan opsional' : 'Jadikan wajib'}</button>
          <button type="button" disabled={sibuk} onClick={() => void simpan(item, false, !item.aktif)}>
            {item.aktif ? 'Nonaktifkan' : 'Aktifkan'}</button>
        </div></td></tr>)}</tbody>
    </table></div>
  </section>;
}
