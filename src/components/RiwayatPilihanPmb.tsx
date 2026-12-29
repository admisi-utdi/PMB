'use client';

import {useEffect, useMemo, useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {labelKelasPmb} from '@/lib/kelas-pmb';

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
 const berubahJalur = (r:Koreksi) => !!r.sebelum.jalur_masuk && !!r.sesudah.jalur_masuk && r.sebelum.jalur_masuk !== r.sesudah.jalur_masuk;
 const berubahProdi = (r:Koreksi) => !!r.sebelum.prodi && !!r.sesudah.prodi && r.sebelum.prodi !== r.sesudah.prodi;
 const labelJalur = (jalur:unknown) => jalur === 'rpl' ? 'RPL' : 'Non-RPL';
 const berubahKelas = (r:Koreksi) => !!r.sebelum.kelas && !!r.sesudah.kelas && r.sebelum.kelas !== r.sesudah.kelas;
 const kelas = (r:Koreksi) => <>{labelKelasPmb(String(r.sebelum.kelas))} → {labelKelasPmb(String(r.sesudah.kelas))}</>;
 const berubahPembiayaan = (r:Koreksi) => !!r.sebelum.pembiayaan && !!r.sesudah.pembiayaan && r.sebelum.pembiayaan !== r.sesudah.pembiayaan;
 const berubahNama=(r:Koreksi)=>!!r.sebelum.nama&&!!r.sesudah.nama&&r.sebelum.nama!==r.sesudah.nama;
 const perubahan = riwayat.filter(r => berubahProdi(r) || berubahJalur(r) || berubahKelas(r) || berubahPembiayaan(r) || berubahNama(r));
 if (!perubahan.length) return null;
 return <section className="riwayat-pilihan-pmb" aria-label="Riwayat perubahan pendaftaran">
  <h3>Riwayat perubahan pendaftaran</h3>
  <ol>{perubahan.map(r => <li key={r.id}>
   <strong>{berubahNama(r)&&!berubahProdi(r)&&!berubahJalur(r)&&!berubahKelas(r)&&!berubahPembiayaan(r)?<>{String(r.sebelum.nama)} → {String(r.sesudah.nama)}</>:berubahPembiayaan(r)?<>Pembiayaan {String(r.sebelum.pembiayaan)} → {String(r.sesudah.pembiayaan)}</>:berubahJalur(r)?<>Jalur {labelJalur(r.sebelum.jalur_masuk)} → {labelJalur(r.sesudah.jalur_masuk)}</>:<>{berubahProdi(r)?<>{namaProdi(r.sebelum.prodi)} → {namaProdi(r.sesudah.prodi)}</>:kelas(r)}</>}</strong>
   {(berubahJalur(r)||berubahPembiayaan(r))&&berubahProdi(r)&&<p>Program studi {namaProdi(r.sebelum.prodi)} → {namaProdi(r.sesudah.prodi)}</p>}
   {berubahKelas(r)&&(berubahJalur(r)||berubahProdi(r))&&<p>{kelas(r)}</p>}
   <span>{new Date(r.dicatat_pada).toLocaleString('id-ID', {dateStyle:'medium',timeStyle:'short'})}</span>
   <p>Alasan: {r.alasan}</p>
  </li>)}</ol>
 </section>;
}
