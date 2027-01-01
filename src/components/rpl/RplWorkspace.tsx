'use client';

import {useCallback, useEffect, useMemo, useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {RplCandidateForm} from './RplCandidateForm';
import {RplAdminReview} from './RplAdminReview';
import {RplBiodataSummary} from './RplBiodataSummary';

type Peran = 'calon' | 'admisi' | 'pengelola' | 'kaprodi';
type Pengajuan = {id: string; pendaftaran_id: string | null; nomor: string | null; nama: string | null;
  kode_prodi: string; status: string; versi_terakhir: number | null; asesmen_id_hasil: string | null};
type Mk = {id: string; kode: string; nama: string; sks: number; semester: number | null;
  jenis: 'transfer' | 'perolehan' | null; bukti: string | null; sksLama: number | null;
  nilai: string | null; catatan: string | null};
type Draf = {asesmenId: string; pengajuanId: string; versi: number; kodeProdi: string;
  sksDasar: number; mataKuliah: Mk[]};
type Isian = {jenis: string; bukti: string; sksLama: string; nilai: string; catatan: string};

const label: Record<string, string> = {
  draf: 'Draf pengajuan', validasi_biaya_pendaftaran: 'Validasi biaya pendaftaran',
  menunggu_berkas: 'Menunggu berkas RPL', verifikasi_berkas: 'Pemeriksaan berkas',
  revisi_berkas: 'Perbaikan berkas', asesmen: 'Asesmen Kaprodi',
  menunggu_pengelola: 'Menunggu Pengelola RPL',
  hasil_kaprodi: 'Hasil siap disampaikan', menunggu_tanggapan: 'Menunggu tanggapan calon',
  peninjauan: 'Peninjauan ulang', disetujui: 'Hasil disetujui',
  tagihan_registrasi: 'Tagihan registrasi', lunas: 'Registrasi lunas', nim_terbit: 'NIM terbit',
};

export function RplWorkspace({peran, nimUrl = '/admin/nim'}: {peran: Peran; nimUrl?: string}) {
  const db = useMemo(createPmbClient, []);
  const [daftar, setDaftar] = useState<Pengajuan[]>([]);
  const [dipilih, setDipilih] = useState('');
  const [draf, setDraf] = useState<Draf | null>(null);
  const [isian, setIsian] = useState<Record<string, Isian>>({});
  const [komentar, setKomentar] = useState('');
  const [alasan, setAlasan] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState('');
  const [galat, setGalat] = useState('');
  const [pendaftaranRpl, setPendaftaranRpl] = useState<{id: string; nomor: string; nama: string; kode_prodi: string}[]>([]);
  const [pendaftaranAdmin, setPendaftaranAdmin] = useState<{id:string;nomor:string;nama:string;kode_prodi:string}[]>([]);
  const [pendaftaranDipilih, setPendaftaranDipilih] = useState('');
  const pengajuan = daftar.find(item => item.id === dipilih);

  const muat = useCallback(async () => {
    const {data, error} = await db.rpc('rpl_daftar_pengajuan');
    if (error) {setGalat('Data RPL belum tersedia. Periksa aktivasi dan akses akun.'); return;}
    const rows = (Array.isArray(data) ? data : []) as Pengajuan[];
    setDaftar(rows);
    setDipilih(current => rows.some(row => row.id === current) ? current : rows[0]?.id ?? '');
  }, [db]);
  useEffect(() => {void muat();}, [muat]);
  useEffect(()=>{if(peran!=='admisi')return;void db.from('pendaftaran')
    .select('id,nomor,nama,kode_prodi,rincian_biaya').contains('rincian_biaya',{jalur:'rpl'})
    .order('dikirim_pada',{ascending:false}).limit(100).then(({data})=>{
      setPendaftaranAdmin((data??[]).map(({id,nomor,nama,kode_prodi})=>({id,nomor,nama,kode_prodi})));
    });},[db,peran]);
  useEffect(() => {if (peran !== 'calon') return; void (async () => {
    const {data: {user}} = await db.auth.getUser(); if (!user) return;
    const {data} = await db.from('pendaftaran').select('id,nomor,nama,kode_prodi,rincian_biaya').eq('pengguna_id', user.id);
    const rows = (data ?? []).filter(row => row.rincian_biaya?.jalur === 'rpl');
    setPendaftaranRpl(rows); setPendaftaranDipilih(rows[0]?.id ?? '');
  })();}, [db, peran]);

  const muatDraf = useCallback(async (id: string) => {
    const {data, error} = await db.rpc('rpl_draf_asesmen', {p_pengajuan: id});
    if (error || !data || typeof data !== 'object') {setDraf(null); return;}
    const value = data as Draf;
    setDraf(value);
    setIsian(Object.fromEntries(value.mataKuliah.map(mk => [mk.id, {
      jenis: mk.jenis ?? '', bukti: mk.bukti ?? '', sksLama: mk.sksLama?.toString() ?? '',
      nilai: mk.nilai ?? '', catatan: mk.catatan ?? '',
    }])));
  }, [db]);
  useEffect(() => {if (peran === 'kaprodi' && pengajuan?.status === 'asesmen') void muatDraf(pengajuan.id);
    else setDraf(null);}, [peran, pengajuan?.id, pengajuan?.status, muatDraf]);

  async function tindakan(nama: string, args: Record<string, unknown>, sukses: string) {
    setSibuk(true); setPesan(''); setGalat('');
    try {
      const {error} = await db.rpc(nama, args);
      if (error) throw error;
      setPesan(sukses);
      await muat();
      if (peran === 'kaprodi' && dipilih) await muatDraf(dipilih);
    } catch (error) {setGalat(error instanceof Error ? error.message : 'Tindakan belum dapat disimpan.');}
    finally {setSibuk(false);}
  }
  async function bukaTranskrip(id: string) {
    setSibuk(true); setGalat('');
    try {
      const {data: {session}} = await db.auth.getSession();
      if (!session?.access_token) throw new Error('Silakan masuk kembali.');
      const response = await fetch(`/api/rpl/transkrip?asesmen=${encodeURIComponent(id)}`,
        {headers: {Authorization: `Bearer ${session.access_token}`}, cache: 'no-store'});
      if (!response.ok) throw new Error('Transkrip belum dapat dibuka.');
      const url = URL.createObjectURL(await response.blob());
      window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {setGalat(error instanceof Error ? error.message : 'Transkrip belum dapat dibuka.');}
    finally {setSibuk(false);}
  }

  return <main className="v2-main"><h1>Rekognisi Pembelajaran Lampau</h1>
    <p>Proses RPL mengikuti pendaftaran PMB dan hasil akademik yang ditetapkan Kaprodi.</p>
    {galat && <p role="alert" className="v2-error">{galat}</p>}
    {pesan && <p role="status" className="v2-info">{pesan}</p>}
    <section className="v2-panel"><h2>Pengajuan</h2>
      {peran==='admisi'&&pendaftaranAdmin.filter(p=>!daftar.some(j=>j.pendaftaran_id===p.id)).length>0&&
        <div><h3>Pendaftaran RPL menunggu pemeriksaan awal</h3>
          {pendaftaranAdmin.filter(p=>!daftar.some(j=>j.pendaftaran_id===p.id)).map(p=><p key={p.id}>
            {p.nomor} · {p.nama} · {p.kode_prodi}{' '}
            <button type="button" disabled={sibuk} onClick={()=>void tindakan('rpl_siapkan_pengajuan',
              {p_pendaftaran:p.id},'Pemeriksaan awal RPL dibuka.')}>Buka pemeriksaan</button></p>)}</div>}
      {peran === 'calon' && !!pendaftaranRpl.length && <div>
        <label>Pendaftaran PMB jalur RPL <select value={pendaftaranDipilih} onChange={e => setPendaftaranDipilih(e.target.value)}>
          {pendaftaranRpl.map(item => <option key={item.id} value={item.id}>{item.nomor} · {item.nama} · {item.kode_prodi}</option>)}
        </select></label>
        <button type="button" disabled={sibuk || !pendaftaranDipilih} onClick={() => void tindakan('rpl_mulai_pengajuan',
          {p_pendaftaran: pendaftaranDipilih}, 'Pengajuan RPL dibuka.')}>Buka pengajuan</button>
      </div>}
      {!daftar.length ? <p>Belum ada pengajuan RPL yang dapat diakses.</p> : <>
        <label>Pilih pengajuan <select value={dipilih} onChange={e => {setDipilih(e.target.value); setPesan(''); setGalat('');}}>
          {daftar.map(item => <option key={item.id} value={item.id}>{item.nomor ?? 'Draf'} · {item.nama ?? item.kode_prodi} · {label[item.status] ?? item.status}</option>)}
        </select></label>
        {pengajuan && <p><strong>{pengajuan.nomor ?? 'Draf RPL'}</strong> · {pengajuan.kode_prodi} · {label[pengajuan.status] ?? pengajuan.status}
          {pengajuan.versi_terakhir ? ` · Versi hasil ${pengajuan.versi_terakhir}` : ''}</p>}
        {peran === 'calon' && pengajuan && ['tagihan_registrasi','lunas','nim_terbit'].includes(pengajuan.status) &&
          <p>Lanjutkan melalui <a href="/calon/tagihan">tagihan PMB</a> dan <a href="/calon/registrasi">registrasi serta NIM</a>.</p>}
      </>}
    </section>
    {peran === 'calon' && pengajuan && <RplCandidateForm key={pengajuan.id} pengajuan={pengajuan.id}
      status={pengajuan.status} onChange={muat}/>}
    {peran !== 'calon' && pengajuan && <RplBiodataSummary key={pengajuan.id} id={pengajuan.id}/>}
    {peran === 'admisi' && pengajuan && <RplAdminReview key={pengajuan.id} id={pengajuan.id}
      pendaftaranId={pengajuan.pendaftaran_id} nomor={pengajuan.nomor} namaCalon={pengajuan.nama}
      status={pengajuan.status} prodi={pengajuan.kode_prodi} nimUrl={nimUrl} onChange={muat}/>} 
    {peran === 'pengelola' && pengajuan?.status === 'menunggu_pengelola' && <section className="v2-panel"><h2>Serah terima ke Kaprodi</h2>
      <p>Periksa ringkasan dan berkas RPL sebelum meneruskan ke Kaprodi prodi tujuan.</p>
      <button type="button" disabled={sibuk} onClick={()=>void tindakan('rpl_teruskan_kaprodi',
        {p_pengajuan:pengajuan.id},'Pengajuan diteruskan ke Kaprodi.')}>Teruskan ke Kaprodi</button></section>}
    {pengajuan?.asesmen_id_hasil && <section className="v2-panel"><h2>Hasil asesmen</h2>
      <button type="button" disabled={sibuk} onClick={() => void bukaTranskrip(pengajuan.asesmen_id_hasil!)}>Buka transkrip PDF</button>
      {peran === 'admisi' && pengajuan.status === 'hasil_kaprodi' && <button type="button" disabled={sibuk}
        onClick={() => void tindakan('rpl_sampaikan_hasil', {p_asesmen: pengajuan.asesmen_id_hasil}, 'Hasil disampaikan kepada calon.')}>Sampaikan hasil</button>}
      {peran === 'calon' && pengajuan.status === 'menunggu_tanggapan' && <div>
        <button type="button" disabled={sibuk} onClick={() => void tindakan('rpl_tanggapi_hasil',
          {p_pengajuan: pengajuan.id, p_asesmen: pengajuan.asesmen_id_hasil, p_keputusan: 'setuju', p_alasan: null},
          'Persetujuan hasil tersimpan.')}>Setuju hasil versi {pengajuan.versi_terakhir}</button>
        <label>Alasan peninjauan <textarea value={alasan} onChange={e => setAlasan(e.target.value)}/></label>
        <button type="button" disabled={sibuk || !alasan.trim()} onClick={() => void tindakan('rpl_tanggapi_hasil',
          {p_pengajuan: pengajuan.id, p_asesmen: pengajuan.asesmen_id_hasil, p_keputusan: 'peninjauan', p_alasan: alasan.trim()},
          'Permintaan peninjauan tersimpan.')}>Ajukan peninjauan</button>
      </div>}
    </section>}
    {peran === 'kaprodi' && pengajuan?.status === 'asesmen' && <section className="v2-panel"><h2>Asesmen Kaprodi</h2>
      {!draf ? <button type="button" disabled={sibuk} onClick={() => void tindakan('rpl_buat_draf_asesmen',
        {p_pengajuan: pengajuan.id}, 'Draf asesmen dibuat.')}>Buat draf asesmen</button> : <>
        <p>Versi {draf.versi} · SKS dasar {draf.sksDasar}</p>
        {draf.mataKuliah.map(mk => {const isi = isian[mk.id] ?? {jenis: '', bukti: '', sksLama: '', nilai: '', catatan: ''};
          const ubah = (patch: Partial<Isian>) => setIsian(before => ({...before, [mk.id]: {...isi, ...patch}}));
          return <fieldset key={mk.id} disabled={sibuk}><legend>{mk.kode} · {mk.nama} · {mk.sks} SKS</legend>
            <label>Keputusan <select value={isi.jenis} onChange={e => ubah({jenis: e.target.value})}>
              <option value="">Tidak diakui</option><option value="transfer">Transfer SKS</option><option value="perolehan">Perolehan SKS</option>
            </select></label>
            {isi.jenis && <><label>Mata kuliah asal atau bukti <input value={isi.bukti} onChange={e => ubah({bukti: e.target.value})}/></label>
              <label>SKS lama <input type="number" min="0" value={isi.sksLama} onChange={e => ubah({sksLama: e.target.value})}/></label>
              <label>Nilai <input value={isi.nilai} onChange={e => ubah({nilai: e.target.value.toUpperCase()})}/></label></>}
            <label>Catatan <input value={isi.catatan} onChange={e => ubah({catatan: e.target.value})}/></label>
            <button type="button" onClick={() => void tindakan('rpl_simpan_penilaian_mk', {
              p_asesmen: draf.asesmenId, p_mata_kuliah: mk.id, p_jenis: isi.jenis || null,
              p_bukti: isi.jenis ? isi.bukti : null, p_sks_lama: isi.jenis && isi.sksLama ? Number(isi.sksLama) : null,
              p_nilai: isi.jenis ? isi.nilai : null, p_catatan: isi.catatan,
            }, `Penilaian ${mk.kode} tersimpan.`)}>Simpan penilaian</button>
          </fieldset>;})}
        <label>Komentar hasil <textarea value={komentar} onChange={e => setKomentar(e.target.value)}/></label>
        <button type="button" disabled={sibuk || !komentar.trim()} onClick={() => void tindakan('rpl_terbitkan_hasil',
          {p_asesmen: draf.asesmenId, p_komentar: komentar.trim()}, 'Hasil asesmen diterbitkan.')}>Terbitkan hasil</button>
      </>}
    </section>}
  </main>;
}

