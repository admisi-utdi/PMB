'use client';

import {useCallback, useEffect, useMemo, useState} from 'react';
import {useOrbitBusy} from '@/components/OrbitDot';
import {createPmbClient} from '@/lib/supabase';
import {RplTabelBerkas} from './RplTabelBerkas';
import styles from './RplAdminReview.module.css';
import kontrol from './RplKontrol.module.css';

type Berkas = {id: string; jenis: string; kategori: string; versi: number; nama: string; status: string; catatan: string | null};
type Detail = {berkas: Berkas[]; kasusA1: string | null; dasarRekognisi: string | null};
type Aturan = {kode: string; nama: string; wajib: boolean; aktif: boolean};
type Kurikulum = {id: string; nama_versi: string; sks_dasar: number};

export function RplAdminReview({id, pendaftaranId, nomor, namaCalon, status, prodi, nimUrl, onChange}: {id: string; pendaftaranId: string | null; nomor: string | null; namaCalon: string | null; status: string; prodi: string; nimUrl: string; onChange: () => Promise<void>}) {
  const db = useMemo(createPmbClient, []);
  const [berkas, setBerkas] = useState<Berkas[]>([]);
  const [aturan, setAturan] = useState<Aturan[]>([]);
  const [kasusA1, setKasusA1] = useState<string | null>(null);
  const [dasarRekognisi, setDasarRekognisi] = useState<string | null>(null);
  const [catatanBerkas, setCatatanBerkas] = useState<Record<string,string>>({});
  const [kurikulum, setKurikulum] = useState<Kurikulum[]>([]);
  const [kurikulumId, setKurikulumId] = useState('');
  const [catatan, setCatatan] = useState('');
  const [periksa,setPeriksa]=useState('');
  const [sibuk, setSibuk] = useOrbitBusy('Memproses pemeriksaan RPL…');
  const [pesan, setPesan] = useState('');
  const [galat, setGalat] = useState('');
  const [lunasUntuk,setLunasUntuk]=useState<string|null>(null);
  const tahapSinkron=status==='tagihan_registrasi'||status==='lunas';
  useEffect(()=>{
    setLunasUntuk(null);
    if(!pendaftaranId||!tahapSinkron)return;
    let aktif=true,urutan=0;
    async function baca(){
      const giliran=++urutan;
      const [tagihan,calon]=await Promise.all([
        db.from('tagihan').select('status').eq('pendaftaran_id',pendaftaranId).eq('jenis','kuliah_pertama').eq('aktif',true),
        db.from('pendaftaran').select('status,rincian_biaya').eq('id',pendaftaranId).maybeSingle()
      ]);
      if(!aktif||giliran!==urutan)return;
      const rincian=calon.data?.rincian_biaya;
      const lunas=!tagihan.error&&!calon.error&&(tagihan.data?.some(t=>t.status==='lunas') ||
        (tagihan.data?.length===0 && calon.data?.status==='diterima' && rincian?.tagihan_pertama===0));
      setLunasUntuk(lunas?pendaftaranId:null);
    }
    void baca();
    window.addEventListener('focus',baca);
    return ()=>{aktif=false;window.removeEventListener('focus',baca)};
  },[db,pendaftaranId,status,tahapSinkron]);
  const muat = useCallback(async () => {
    const [d, k, syarat] = await Promise.all([
      db.rpc('rpl_detail_pengajuan', {p_pengajuan: id}),
      db.rpc('rpl_daftar_kurikulum', {p_prodi: prodi}),
      db.rpc('rpl_daftar_syarat_berkas'),
    ]);
    if (d.error || !d.data) {setGalat('Detail pengajuan belum dapat dibuka.'); return;}
    const detail=d.data as Detail;
    setBerkas(detail.berkas ?? []);setKasusA1(detail.kasusA1);setDasarRekognisi(detail.dasarRekognisi);
    if(!syarat.error&&Array.isArray(syarat.data))setAturan(syarat.data as Aturan[]);
    if (!k.error) {const rows = (Array.isArray(k.data) ? k.data : []) as Kurikulum[];
      setKurikulum(rows); setKurikulumId(old => rows.some(row => row.id === old) ? old : rows[0]?.id ?? '');}
  }, [db, id, prodi]);
  useEffect(() => {void muat();}, [muat, status]);
  async function lakukan(nama: string, args: Record<string, unknown>, sukses: string) {
    setSibuk(true); setGalat(''); setPesan('');
    try {const {error} = await db.rpc(nama, args); if (error) {
      const pesan = error.code === 'P0001' ? error.message
        : nama === 'rpl_terbitkan_tagihan' ? 'Penerbitan tagihan gagal. Muat ulang pemeriksaan untuk melihat status terakhir. Jika masih gagal, sampaikan kode '+(error.code || 'RPC')+' ke pengelola sistem.'
        : 'Tindakan gagal. Muat ulang pemeriksaan dan periksa status pengajuan.';
      throw new Error(pesan);
    }
      setPesan(sukses); await muat(); await onChange();}
    catch (error) {setGalat(error instanceof Error ? error.message : 'Tindakan gagal.');}
    finally {setSibuk(false);}
  }
  async function terbitkanSurat(){
    if(!pendaftaranId)return;
    setSibuk(true);setGalat('');setPesan('');
    try{
      const {data:{session}}=await db.auth.getSession();
      if(!session)throw Error('Silakan masuk kembali.');
      const response=await fetch('/api/penerimaan',{method:'POST',headers:{
        Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},
        body:JSON.stringify({pendaftaran_id:pendaftaranId,perbarui_pdf:false,konfirmasi_belum_terkirim:false})});
      const result=await response.json();
      if(!response.ok)throw Error(result.pesan??'Surat penerimaan belum terbit.');
      setPesan('Surat penerimaan diterbitkan melalui alur PMB.');
    }catch(error){setGalat(error instanceof Error?error.message:'Surat penerimaan belum terbit.');}
    finally{setSibuk(false)}
  }
  const terbaru = berkas.filter(b => !berkas.some(x => x.kategori === b.kategori && x.jenis === b.jenis && x.versi > b.versi));
  const kodeA1=kasusA1==='pindahan'?'a1_pindah':kasusA1==='mengundurkan_diri'?'a1_pengunduran_diri':'a1_ijazah';
  const wajibA2=dasarRekognisi==='transfer'||dasarRekognisi==='keduanya';
  const syaratAwal=aturan.filter(a=>a.aktif&&(a.kode===kodeA1||a.kode==='a2'||/^a(?:[3-9]|1[0-6])$/.test(a.kode)))
    .sort((a,b)=>Number(a.kode.match(/^a(\d+)/)?.[1]??99)-Number(b.kode.match(/^a(\d+)/)?.[1]??99));
  const tampil=syaratAwal.map(a=>({aturan:a,berkas:terbaru.find(b=>b.kategori==='awal'&&b.jenis===a.kode),
    wajib:a.kode===kodeA1||a.kode==='a2'&&wajibA2||a.wajib}));
  const sesuai=tampil.filter(item=>item.wajib&&item.berkas?.status==='sesuai').length;
  const jumlahWajib=tampil.filter(item=>item.wajib).length;
  async function periksaBerkas(b:Berkas,hasil:'sesuai'|'perbaiki'){
    await lakukan('rpl_periksa_berkas',{p_berkas:b.id,p_status:hasil,
      p_catatan:hasil==='perbaiki'?catatanBerkas[b.id]?.trim():null},
      hasil==='sesuai'?'Berkas dinyatakan sesuai.':'Catatan perbaikan berkas disimpan.');
    setCatatanBerkas(before=>({...before,[b.id]:''}));
  }
  return <section className="v2-panel"><h2>Pemeriksaan Admisi dan registrasi</h2>
    {galat && <p role="alert" className="v2-error">{galat}</p>}{pesan && <p role="status" className="v2-info">{pesan}</p>}
    {status === 'verifikasi_berkas' && <div className={kontrol.bagian}>
      <p>Setelah semua berkas sesuai, tetapkan kurikulum tujuan lalu serahkan ke tahap Pengelola RPL. Sementara, Admin dapat meneruskan tahap tersebut dari halaman ini.</p>
      {!kurikulum.length&&<p role="status" className="v2-lock-note">Belum ada kurikulum terbit untuk prodi ini. Siapkan dan publikasikan melalui tab Katalog kurikulum terlebih dahulu.</p>}
      <div className={kontrol.formSatuBaris}><label>Kurikulum terbit <select value={kurikulumId} onChange={e => setKurikulumId(e.target.value)}>
        {kurikulum.map(k => <option key={k.id} value={k.id}>{k.nama_versi} · {k.sks_dasar} SKS</option>)}
      </select></label>
      <button type="button" disabled={sibuk || !kurikulumId} onClick={() => void lakukan('rpl_tetapkan_kurikulum',
        {p_pengajuan: id, p_kurikulum: kurikulumId}, 'Kurikulum ditetapkan.')}>Tetapkan kurikulum</button></div>
      <label>Catatan perbaikan <span aria-hidden="true">*</span><textarea aria-describedby="petunjuk-perbaikan" value={catatan} onChange={e => setCatatan(e.target.value)}/></label><small id="petunjuk-perbaikan">Untuk meminta perbaikan, tandai berkas yang perlu diperbaiki lalu isi catatan minimal 1 karakter selain spasi.</small>
      <div className={kontrol.aksi}>
      <button type="button" disabled={sibuk || !catatan.trim()} onClick={() => void lakukan('rpl_lanjut_tahap',
        {p_pengajuan: id, p_tindakan: 'minta_perbaikan', p_catatan: catatan.trim()}, 'Perbaikan diminta.')}>Minta perbaikan</button>
      <button type="button" className="v2-primary" disabled={sibuk} onClick={() => void lakukan('rpl_lanjut_tahap',
        {p_pengajuan: id, p_tindakan: 'teruskan_asesmen', p_catatan: null}, 'Pengajuan diserahkan ke Pengelola RPL.')}>Serahkan ke Pengelola RPL</button>
      </div>
    </div>}
    {status==='asesmen'&&<p role="status" className="v2-info"><strong>Sudah diteruskan ke Kaprodi.</strong> Berkas tetap dapat dilihat di bawah. Pengajuan menunggu hasil asesmen.</p>}
    {status === 'peninjauan' && <div className={kontrol.bagian}><label>Catatan perbaikan bukti susulan
      <textarea value={catatan} onChange={e => setCatatan(e.target.value)}/></label>
      <div className={kontrol.aksi}><button type="button" disabled={sibuk} onClick={() => void lakukan('rpl_lanjut_tahap',
        {p_pengajuan: id, p_tindakan: 'teruskan_peninjauan', p_catatan: null}, 'Peninjauan diteruskan ke Kaprodi.')}>Teruskan peninjauan</button></div></div>}
    {status === 'disetujui' && <button type="button" disabled={sibuk} onClick={() => void lakukan('rpl_terbitkan_tagihan',
      {p_pengajuan: id}, 'Calon ditetapkan diterima; tagihan registrasi dihitung dari hasil RPL.')}>Tetapkan diterima dan terbitkan tagihan registrasi</button>}
    {['tagihan_registrasi','lunas','nim_terbit'].includes(status)&&pendaftaranId&&
      <button type="button" disabled={sibuk} onClick={()=>void terbitkanSurat()}>Terbitkan surat penerimaan</button>}
    {tahapSinkron && <><button type="button" disabled={sibuk||!pendaftaranId||lunasUntuk!==pendaftaranId} onClick={() => void lakukan(
      'rpl_sinkron_registrasi', {p_pengajuan: id}, 'Status pembayaran dan NIM disinkronkan.')}>Sinkron pembayaran dan NIM</button><p><small>{lunasUntuk&&lunasUntuk===pendaftaranId?'Sinkronkan status RPL dengan pembayaran dan NIM yang sudah tercatat di PMB.':'Sinkronisasi tersedia setelah pembayaran registrasi terverifikasi.'} Penerbitan NIM dilakukan melalui menu NIM.</small></p></>}
    {status === 'lunas' && <p>Jika syarat registrasi PMB lengkap, terbitkan NIM melalui <a href={nimUrl}>halaman NIM</a>, lalu sinkronkan kembali status RPL.</p>}
    {status!=='validasi_biaya_pendaftaran'&&<div className={styles.pemeriksaan}><h3>Pemeriksaan berkas RPL</h3>
      <p>{sesuai}/{jumlahWajib} berkas wajib sesuai.</p>
      <RplTabelBerkas baris={[...tampil.map(r=>({kode:r.aturan.kode,nama:r.aturan.nama,wajib:r.wajib,berkas:r.berkas})),
        ...terbaru.filter(b=>!tampil.some(r=>r.berkas?.id===b.id)).map(b=>({kode:b.jenis,nama:aturan.find(a=>a.kode===b.jenis)?.nama??b.jenis,berkas:b}))]}
        tindakan={({berkas:b})=>{
          if(!b||b.status!=='menunggu'||!(b.kategori==='susulan'?status==='peninjauan':['verifikasi_berkas','revisi_berkas'].includes(status)))return null;
          if(periksa!==b.id)return <button type="button" onClick={()=>setPeriksa(b.id)}>Periksa</button>;
          return <><div><label>Catatan Admin <span aria-hidden="true">*</span><textarea aria-describedby={'petunjuk-'+b.id} value={catatanBerkas[b.id]??''} onChange={e=>setCatatanBerkas(old=>({...old,[b.id]:e.target.value}))}/></label><small id={'petunjuk-'+b.id}>Untuk mengaktifkan Minta perbaikan, isi minimal 3 karakter. Spasi di awal dan akhir tidak dihitung. Untuk Sesuai, catatan boleh kosong.</small></div>
          <button type="button" disabled={sibuk} onClick={()=>void periksaBerkas(b,'sesuai')}>Sesuai</button>
          <button type="button" disabled={sibuk||(catatanBerkas[b.id]?.trim().length??0)<3} onClick={()=>void periksaBerkas(b,'perbaiki')}>Minta perbaikan</button>
          <button type="button" onClick={()=>setPeriksa('')}>Batal</button></>;
        }}/></div>}
  </section>;
}
