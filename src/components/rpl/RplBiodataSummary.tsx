'use client';

import {useEffect, useMemo, useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import styles from './RplBiodataSummary.module.css';

type Detail = {kasusA1?: string; statusPerkawinan?: string; kebangsaan?: string; alamatKtp?: string;
  kodePos?: string; pendidikanTerakhir?: string; institusiAsal?: string; prodiAsal?: string;
  tahunLulus?: number; instansiPekerjaan?: string; teleponRumah?: string; teleponKantor?: string;
  dasarRekognisi?: string; riwayatPekerjaan?: unknown[]};
const labelStatus: Record<string, string> = {belum_kawin: 'Belum kawin', kawin: 'Kawin',
  cerai_hidup: 'Cerai hidup', cerai_mati: 'Cerai mati'};

export function RplBiodataSummary({id}: {id: string}) {
  const db = useMemo(createPmbClient, []);
  const [detail, setDetail] = useState<Detail | null>(null);
  useEffect(() => {void db.rpc('rpl_detail_pengajuan', {p_pengajuan: id}).then(({data}) =>
    setDetail(data as Detail | null));}, [db, id]);
  if (!detail) return null;
  const alamat=(detail.alamatKtp??'').split('\n');
  const labelRiwayat:Record<string,string>={lulusan:'Lulusan',pindahan:'Pindahan',mengundurkan_diri:'Mengundurkan diri'};
  const baris: [string, string | number | undefined][] = [
    ['Riwayat pendidikan', labelRiwayat[detail.kasusA1??'']??detail.kasusA1], ['Status perkawinan', labelStatus[detail.statusPerkawinan ?? ''] ?? detail.statusPerkawinan],
    ['Kebangsaan', detail.kebangsaan], ['Alamat KTP', alamat[0]],
    ['Provinsi',alamat[1]],['Kabupaten/kota',alamat[2]],['Kecamatan',alamat[3]],['Desa/kelurahan',alamat[4]],['Kode pos', detail.kodePos],
    ['Pendidikan terakhir', detail.pendidikanTerakhir], ['Perguruan tinggi asal', detail.institusiAsal],
    ['Program studi asal', detail.prodiAsal], ['Tahun lulus', detail.tahunLulus],
    ['Instansi pekerjaan', detail.instansiPekerjaan], ['Telepon rumah', detail.teleponRumah],
    ['Telepon kantor', detail.teleponKantor],
    ['Riwayat pekerjaan', (detail.riwayatPekerjaan ?? []).map(String).join('; ')],
  ];
  if (!baris.some(([label, value]) => label !== 'Kebangsaan' && String(value ?? '').trim())) return null;
  return <section className={`v2-panel ${styles.root}`}><h2>Biodata tambahan RPL</h2><dl className={styles.grid}>{baris.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{String(value??'').trim()||'Belum diisi'}</dd></div>)}</dl></section>;
}

