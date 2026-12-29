'use client';

import {useState, type FormEvent} from 'react';
import type {MataKuliah, ProdiRpl} from './model';
import styles from './RplPreview.module.css';

export function RplCatalogForm({daftar, ubah}: {daftar: ProdiRpl[]; ubah: (daftar: ProdiRpl[]) => void}) {
  const [prodiKode, setProdiKode] = useState(daftar[0].kode);
  const [kodeMk, setKodeMk] = useState('');
  const [pesan, setPesan] = useState('');
  const [galat, setGalat] = useState('');
  const prodi = daftar.find(item => item.kode === prodiKode)!;
  const mk = prodi.mataKuliah.find(item => item.kode === kodeMk);

  function ganti(daftarMk: MataKuliah[]) {
    ubah(daftar.map(item => item.kode === prodiKode ? {...item, mataKuliah: daftarMk} : item));
  }

  function simpan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const kode = String(data.get('kode')).trim().toUpperCase();
    const nama = String(data.get('nama')).trim();
    const sks = Number(data.get('sks'));
    const semester = Number(data.get('semester'));
    const sifat = data.get('sifat') === 'pilihan' ? 'pilihan' : 'wajib';
    if (!kode || !nama || !Number.isInteger(sks) || sks < 0 || !Number.isInteger(semester) || semester < 1) {
      setGalat('Isi kode, nama, SKS, dan semester dengan benar.');
      return;
    }
    if (prodi.mataKuliah.some(item => item.kode === kode && item.kode !== kodeMk)) {
      setGalat('Kode MK sudah dipakai dalam rancangan prodi ini.');
      return;
    }
    const hasil: MataKuliah = {kode, nama, sks, semester, sifat, baris: mk?.baris ?? 0};
    ganti(mk ? prodi.mataKuliah.map(item => item.kode === kodeMk ? hasil : item) : [...prodi.mataKuliah, hasil]);
    setKodeMk(kode);
    setGalat('');
    setPesan('Koreksi tersimpan dalam rancangan simulasi.');
  }

  return <details className={styles.block}>
    <summary>Koreksi rancangan katalog</summary>
    <p className={styles.intro}>Katalog awal berasal dari SiReKa untuk S1 dan daftar Admisi untuk S2. Koreksi di sini berlaku untuk simulasi berikutnya.</p>
    <div className={styles.grid}>
      <label>Prodi katalog<select value={prodiKode} onChange={e => {setProdiKode(e.target.value);setKodeMk('');setGalat('');setPesan('');}}>
        {daftar.map(item => <option value={item.kode} key={item.kode}>{item.jenjang} {item.nama}</option>)}
      </select></label>
      <label>Mata kuliah<select value={kodeMk} onChange={e => {setKodeMk(e.target.value);setGalat('');setPesan('');}}>
        <option value="">Tambah mata kuliah</option>{prodi.mataKuliah.map(item => <option value={item.kode} key={item.kode}>{item.kode} · {item.nama}</option>)}
      </select></label>
    </div>
    <p><small>{prodi.versi} · {prodi.mataKuliah.length} mata kuliah · {prodi.sksDasar} SKS dasar</small></p>
    <form key={prodiKode + ':' + kodeMk} onSubmit={simpan}>
      <div className={styles.grid}>
        <label>Kode MK<input name="kode" required defaultValue={mk?.kode}/></label>
        <label>Nama MK<input name="nama" required defaultValue={mk?.nama}/></label>
        <label>SKS<input name="sks" required type="number" min="0" step="1" defaultValue={mk?.sks}/></label>
        <label>Semester<input name="semester" required type="number" min="1" step="1" defaultValue={mk?.semester}/></label>
        <label>Wajib atau pilihan<select name="sifat" defaultValue={mk?.sifat ?? 'wajib'}><option value="wajib">Wajib</option><option value="pilihan">Pilihan</option></select></label>
      </div>
      <div className={styles.actions}>
        <button type="submit" className={styles.primary}>Simpan koreksi katalog</button>
        {mk && <button type="button" onClick={() => {ganti(prodi.mataKuliah.filter(item => item.kode !== mk.kode));setKodeMk('');setGalat('');setPesan('Mata kuliah dikeluarkan dari rancangan simulasi.');}}>Nonaktifkan dari rancangan</button>}
      </div>
    </form>
    {pesan && <p role="status">{pesan}</p>}
    {galat && <p className={styles.alert} role="alert">{galat}</p>}
  </details>;
}
