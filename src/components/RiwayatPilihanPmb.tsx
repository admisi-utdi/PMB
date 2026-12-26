'use client';

import {useEffect, useMemo, useState} from 'react';
import {createPmbClient} from '@/lib/supabase';

type Koreksi = {
 id: string;
 sebelum: Record<string, unknown>;
 sesudah: Record<string, unknown>;
 alasan: string;
 dicatat_pada: string;
};
type Prodi = {kode: string; nama: string};

export function RiwayatPilihanPmb({pendaftaranId, prodi}:{pendaftaranId:string;prodi:Prodi[]}) {
 const db = useMemo(() => createPmbClient(), []);
 const [riwayat, setRiwayat] = useState<Koreksi[]>([]);
 const [galat, setGalat] = useState('');
 useEffect(() => {
  let aktif = true;
  void db.from('koreksi_pilihan_pmb')
   .select('id,sebelum,sesudah,alasan,dicatat_pada')
   .eq('pendaftaran_id', pendaftaranId)
   .order('dicatat_pada', {ascending:true})
   .then(({data,error}) => {
    if (!aktif) return;
    if (error) setGalat('Riwayat perubahan belum dapat dimuat.');
    else setRiwayat((data??[]) as Koreksi[]);
   });
  return () => {aktif=false};
 }, [db, pendaftaranId]);
 const namaProdi = (kode:unknown) => prodi.find(p => p.kode === kode)?.nama ?? String(kode??'Belum dipilih');
 if (galat) return <p className="v2-note" role="status">{galat}</p>;
 const perubahan = riwayat.filter(r => r.sebelum.prodi !== r.sesudah.prodi && r.sebelum.prodi && r.sesudah.prodi);
 if (!perubahan.length) return null;
 return <section className="riwayat-pilihan-pmb" aria-label="Riwayat perubahan program studi">
  <h3>Riwayat perubahan program studi</h3>
  <ol>{perubahan.map(r => <li key={r.id}>
   <strong>{namaProdi(r.sebelum.prodi)} → {namaProdi(r.sesudah.prodi)}</strong>
   <span>{new Date(r.dicatat_pada).toLocaleString('id-ID', {dateStyle:'medium',timeStyle:'short'})}</span>
   <p>Alasan: {r.alasan}</p>
  </li>)}</ol>
 </section>;
}
