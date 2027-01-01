'use client';

import {useCallback, useEffect, useMemo, useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {Check,Clock3,Eye,FilePenLine,FileWarning,CircleCheck,Download,Minus} from 'lucide-react';
import styles from './RplAdminReview.module.css';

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
  const [awal, setAwal] = useState<{id:string;jenis:string;nama:string}[]>([]);
  const [awalDiperiksa, setAwalDiperiksa] = useState(false);
  const [bukaRincian, setBukaRincian] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState('');
  const [galat, setGalat] = useState('');
  const muat = useCallback(async () => {
    const [d, k, syarat, dokumenAwal] = await Promise.all([
      db.rpc('rpl_detail_pengajuan', {p_pengajuan: id}),
      db.rpc('rpl_daftar_kurikulum', {p_prodi: prodi}),
      db.rpc('rpl_daftar_syarat_berkas'),
      db.rpc('rpl_berkas_awal_pmb',{p_pengajuan:id}),
    ]);
    if (d.error || !d.data) {setGalat('Detail pengajuan belum dapat dibuka.'); return;}
    const detail=d.data as Detail;
    setBerkas(detail.berkas ?? []);setKasusA1(detail.kasusA1);setDasarRekognisi(detail.dasarRekognisi);
    if(!syarat.error&&Array.isArray(syarat.data))setAturan(syarat.data as Aturan[]);
    if(!dokumenAwal.error&&Array.isArray(dokumenAwal.data))setAwal(dokumenAwal.data);
    if (!k.error) {const rows = (Array.isArray(k.data) ? k.data : []) as Kurikulum[];
      setKurikulum(rows); setKurikulumId(old => rows.some(row => row.id === old) ? old : rows[0]?.id ?? '');}
  }, [db, id, prodi]);
  useEffect(() => {void muat();}, [muat, status]);
  async function lakukan(nama: string, args: Record<string, unknown>, sukses: string) {
    setSibuk(true); setGalat(''); setPesan('');
    try {const {error} = await db.rpc(nama, args); if (error) throw error;
      setPesan(sukses); await muat(); await onChange();}
    catch (error) {setGalat(error instanceof Error ? error.message : 'Tindakan gagal.');}
    finally {setSibuk(false);}
  }
  async function unduh(berkasId: string) {
    const {data: {session}} = await db.auth.getSession();
    if (!session) {setGalat('Silakan masuk kembali.'); return;}
    const response = await fetch(`/api/rpl/berkas?id=${encodeURIComponent(berkasId)}`,
      {headers: {Authorization: `Bearer ${session.access_token}`}, cache: 'no-store'});
    if (!response.ok) {setGalat('Berkas belum dapat dibuka.'); return;}
    const url = URL.createObjectURL(await response.blob()); window.open(url, '_blank', 'noopener,noreferrer');
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  async function unduhAwal(item:{id:string;nama:string}) {
    setSibuk(true);setGalat('');
    try {
      const {data, error}=await db.from('berkas_pendaftaran').select('lokasi_berkas,nama_asli').eq('id',item.id).single();
      if(error||!data)throw Error('Berkas awal tidak tersedia.');
      let blob:Blob;
      if(data.lokasi_berkas.includes('/drive/')){
        const {data:{session}}=await db.auth.getSession();
        if(!session)throw Error('Silakan masuk kembali.');
        const response=await fetch(`/api/berkas?id=${encodeURIComponent(item.id)}`,{headers:{Authorization:`Bearer ${session.access_token}`}});
        if(!response.ok)throw Error('Berkas awal belum dapat diunduh.');
        blob=await response.blob();
      }else{
        const response=await db.storage.from('berkas-pmb').download(data.lokasi_berkas);
        if(response.error)throw response.error;blob=response.data;
      }
      const url=URL.createObjectURL(blob);const link=document.createElement('a');
      link.href=url;link.download=data.nama_asli||item.nama;link.click();
      window.setTimeout(()=>URL.revokeObjectURL(url),60_000);
    }catch(error){setGalat(error instanceof Error?error.message:'Berkas awal belum dapat dibuka.');}
    finally{setSibuk(false);}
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
    {status === 'validasi_biaya_pendaftaran' && <div className={styles.pemeriksaan}><h3>Pembayaran dan syarat awal pendaftaran</h3>
      <p>Pastikan biaya pendaftaran telah lunas pada Pembayaran PMB. Periksa keterbacaan berkas awal melalui detail pendaftaran.</p>
      <div className={styles.awal}>{awal.map(item=><button type="button" key={item.id} disabled={sibuk}
        onClick={()=>void unduhAwal(item)}><Download size={16} aria-hidden="true"/>
        <span>Unduh {item.jenis.replaceAll('_',' ')} <small>{item.nama}</small></span></button>)}</div>
      {!awal.length&&<p>Belum ada berkas awal pendaftaran.</p>}
      {pendaftaranId&&<a href={`/admin/pendaftaran?cari=${encodeURIComponent(nomor??'')}&detail=${encodeURIComponent(pendaftaranId)}`}>Buka ringkasan pendaftaran PMB</a>}
      <label><input type="checkbox" checked={awalDiperiksa} onChange={e=>setAwalDiperiksa(e.target.checked)}/> Saya sudah memeriksa pembayaran dan keterbacaan syarat awal.</label>
      <button type="button" disabled={sibuk||!awalDiperiksa||!awal.length} onClick={() => void lakukan(
        'rpl_validasi_awal', {p_pengajuan: id, p_catatan: 'Pembayaran dan berkas awal telah diperiksa Admin.'},
        'Pemeriksaan awal selesai. Formulir RPL calon terbuka.')}>Selesaikan pemeriksaan awal</button></div>}
    {status === 'verifikasi_berkas' && <div>
      <label>Kurikulum terbit <select value={kurikulumId} onChange={e => setKurikulumId(e.target.value)}>
        {kurikulum.map(k => <option key={k.id} value={k.id}>{k.nama_versi} · {k.sks_dasar} SKS</option>)}
      </select></label>
      <button type="button" disabled={sibuk || !kurikulumId} onClick={() => void lakukan('rpl_tetapkan_kurikulum',
        {p_pengajuan: id, p_kurikulum: kurikulumId}, 'Kurikulum ditetapkan.')}>Tetapkan kurikulum</button>
      <label>Catatan perbaikan <textarea value={catatan} onChange={e => setCatatan(e.target.value)}/></label>
      <button type="button" disabled={sibuk || !catatan.trim()} onClick={() => void lakukan('rpl_lanjut_tahap',
        {p_pengajuan: id, p_tindakan: 'minta_perbaikan', p_catatan: catatan.trim()}, 'Perbaikan diminta.')}>Minta perbaikan</button>
      <button type="button" disabled={sibuk} onClick={() => void lakukan('rpl_lanjut_tahap',
        {p_pengajuan: id, p_tindakan: 'teruskan_asesmen', p_catatan: null}, 'Pengajuan diserahkan ke Pengelola RPL.')}>Serahkan ke Pengelola RPL</button>
    </div>}
    {status === 'peninjauan' && <div><label>Catatan perbaikan bukti susulan
      <textarea value={catatan} onChange={e => setCatatan(e.target.value)}/></label>
      <button type="button" disabled={sibuk} onClick={() => void lakukan('rpl_lanjut_tahap',
        {p_pengajuan: id, p_tindakan: 'teruskan_peninjauan', p_catatan: null}, 'Peninjauan diteruskan ke Kaprodi.')}>Teruskan peninjauan</button></div>}
    {status === 'disetujui' && <button type="button" disabled={sibuk} onClick={() => void lakukan('rpl_terbitkan_tagihan',
      {p_pengajuan: id}, 'Calon ditetapkan diterima; tagihan registrasi dihitung dari hasil RPL.')}>Tetapkan diterima dan hitung registrasi</button>}
    {['tagihan_registrasi','lunas','nim_terbit'].includes(status)&&pendaftaranId&&
      <button type="button" disabled={sibuk} onClick={()=>void terbitkanSurat()}>Terbitkan surat penerimaan</button>}
    {['tagihan_registrasi','lunas'].includes(status) && <button type="button" disabled={sibuk} onClick={() => void lakukan(
      'rpl_sinkron_registrasi', {p_pengajuan: id}, 'Status pembayaran dan NIM disinkronkan.')}>Sinkron pembayaran dan NIM</button>}
    {status === 'lunas' && <p>Jika syarat registrasi PMB lengkap, terbitkan NIM melalui <a href={nimUrl}>halaman NIM</a>, lalu sinkronkan kembali status RPL.</p>}
    {status!=='validasi_biaya_pendaftaran'&&!!tampil.length&&<div className={styles.pemeriksaan}><div className={styles.heading}><h3>Syarat awal RPL</h3>
      <p>{sesuai}/{jumlahWajib} berkas wajib sesuai. Klik ikon berwarna untuk membuka dokumen, lalu periksa rinciannya.</p></div>
      <div className={styles.legenda} aria-label="Legenda nomor berkas RPL">{tampil.map(({aturan:a,wajib},i)=><span key={a.kode}><b>{i+1}.</b> {a.nama}{wajib?' (wajib)':''}</span>)}</div>
      <div className={styles.tabelGulung}><table className={styles.tabel} aria-label="Pemeriksaan berkas RPL"><thead><tr>
        <th scope="col">No. PMB</th><th scope="col">Nama calon</th><th scope="col">Kelengkapan</th>
        {tampil.map(({aturan:a},i)=><th scope="col" key={a.kode} title={a.nama}>{i+1}</th>)}
      </tr></thead><tbody><tr><td>{nomor??'—'}</td><th scope="row">{namaCalon??'—'}</th>
        <td>{sesuai}/{jumlahWajib} wajib sesuai</td>{tampil.map(({aturan:a,berkas:b})=><td key={a.kode}>
          {b?<button type="button" className={styles.ikonBerkas} data-status={b.status}
            title={`Buka ${a.nama} · ${b.status}`} aria-label={`Buka ${a.nama} · ${b.status}`}
            onClick={()=>void unduh(b.id)}>{b.status==='sesuai'?<Check size={16}/>:b.status==='menunggu'?<Clock3 size={16}/>:<FileWarning size={16}/>}</button>:
            <span className={styles.ikonBerkas} data-status="belum" title={`${a.nama} belum diunggah`}><Minus size={16}/></span>}
        </td>)}</tr></tbody></table></div>
      <button type="button" className={styles.bukaRincian} aria-expanded={bukaRincian}
        onClick={()=>setBukaRincian(value=>!value)}>{bukaRincian?'Tutup rincian pemeriksaan':'Buka rincian pemeriksaan'}</button>
      {bukaRincian&&<div className={styles.grid}>{tampil.map(({aturan:a,berkas:b,wajib})=><article className={styles.item} key={a.kode}>
        <h4>{a.nama} {wajib&&<span className={styles.wajib}>Wajib</span>}</h4>
        <div className={styles.status} data-status={b?.status??'belum'}>
          {b?.status==='sesuai'?<CircleCheck size={18}/>:b?.status==='menunggu'?<Clock3 size={18}/>:<FileWarning size={18}/>}
          <span>{b?.status==='sesuai'?'Sesuai':b?.status==='perbaiki'?'Perlu perbaikan':b?.status==='menunggu'?'Menunggu pemeriksaan':'Belum diunggah'}</span>
        </div>
        {b&&<><p className={styles.filename}>{b.nama} · versi {b.versi}</p>{b.catatan&&<p className={styles.catatan}>Catatan: {b.catatan}</p>}
          {status==='verifikasi_berkas'&&b.status==='menunggu'&&<textarea aria-label={`Catatan perbaikan ${a.nama}`}
            placeholder="Catatan untuk calon jika perlu perbaikan" value={catatanBerkas[b.id]??''}
            onChange={e=>setCatatanBerkas(before=>({...before,[b.id]:e.target.value}))}/>}
          <div className={styles.aksi} role="group" aria-label={`Tindakan ${a.nama}`}>
            <button type="button" title="Lihat berkas" aria-label={`Lihat ${a.nama}`} onClick={()=>void unduh(b.id)}><Eye size={18}/></button>
            {status==='verifikasi_berkas'&&b.status==='menunggu'&&<>
              <button type="button" title="Minta perbaikan" aria-label={`Minta perbaikan ${a.nama}`}
                disabled={sibuk||(catatanBerkas[b.id]?.trim().length??0)<3} onClick={()=>void periksaBerkas(b,'perbaiki')}><FilePenLine size={18}/></button>
              <button type="button" className="v2-primary" title="Tandai sesuai" aria-label={`Tandai sesuai ${a.nama}`}
                disabled={sibuk} onClick={()=>void periksaBerkas(b,'sesuai')}><Check size={18}/></button>
            </>}
          </div></>}
      </article>)}</div>}</div>}
    {status==='peninjauan'&&terbaru.some(b=>b.kategori==='susulan')&&<div className={styles.pemeriksaan}><h3>Bukti peninjauan</h3>
      <div className={styles.grid}>{terbaru.filter(b=>b.kategori==='susulan').map(b=><article className={styles.item} key={b.id}>
        <h4>{b.jenis.toUpperCase()}</h4><p>{b.nama} · {b.status}</p>
        <textarea aria-label={`Catatan perbaikan ${b.nama}`} placeholder="Catatan perbaikan" value={catatanBerkas[b.id]??''}
          onChange={e=>setCatatanBerkas(before=>({...before,[b.id]:e.target.value}))}/>
        <div className={styles.aksi}><button type="button" onClick={()=>void unduh(b.id)}><Eye size={18}/></button>
          {b.status==='menunggu'&&<><button type="button" disabled={sibuk||(catatanBerkas[b.id]?.trim().length??0)<3}
            onClick={()=>void periksaBerkas(b,'perbaiki')}><FilePenLine size={18}/></button>
            <button type="button" className="v2-primary" disabled={sibuk} onClick={()=>void periksaBerkas(b,'sesuai')}><Check size={18}/></button></>}</div>
      </article>)}</div></div>}
  </section>;
}

