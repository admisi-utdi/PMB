'use client';

import {useCallback, useEffect, useMemo, useRef, useState, type ReactNode} from 'react';
import {Pencil, Save} from 'lucide-react';
import {useOrbitBusy} from '@/components/OrbitDot';
import {createPmbClient} from '@/lib/supabase';
import {RplDokumenKaprodi} from './RplDokumenKaprodi';
import {RplCandidateForm} from './RplCandidateForm';
import {RplAdminReview} from './RplAdminReview';
import {RplBiodataSummary} from './RplBiodataSummary';
import {RplJadwalWawancara, RplPengelolaPanel} from './RplPengelolaPanel';
import {RplHasilBaca} from './RplHasilBaca';
import styles from './RplAsesmenKaprodi.module.css';
import kontrol from './RplKontrol.module.css';

type Peran = 'calon' | 'admisi' | 'pengelola' | 'kaprodi';
type Pengajuan = {id: string; pendaftaran_id: string | null; nomor: string | null; nama: string | null;
  kode_prodi: string; status: string; versi_terakhir: number | null; asesmen_id_hasil: string | null};
type Mk = {id: string; kode: string; nama: string; sks: number; semester: number | null;
  tersimpan:boolean; jenis: 'transfer' | 'perolehan' | null; bukti: string | null; sksLama: number | null;
  nilai: string | null; bobot:number|null; catatan: string | null};
type Draf = {asesmenId: string; pengajuanId: string; versi: number; kodeProdi: string;
  sksDasar: number; mataKuliah: Mk[]; skalaNilai:string[]};
type Isian = {jenis: string; bukti: string; sksLama: string; nilai: string; catatan: string};
const formatIpk=new Intl.NumberFormat('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2});

function BagianLipat({judul,children,buka=false,judulPanel=false}:{
  judul:string;children:ReactNode;buka?:boolean;judulPanel?:boolean;
}){
  return <details className={`v2-panel ${kontrol.lipat} ${styles.bagianLipat}`} open={buka}>
    <summary>{judul}</summary><div className={judulPanel?`${styles.isiLipat} ${styles.panelDalam}`:styles.isiLipat}>{children}</div>
  </details>;
}

function DetailKaprodi({aktif,judul,terbuka,ubah,children}:{
  aktif:boolean;judul:string;terbuka:boolean;ubah:(nilai:boolean)=>void;children:ReactNode;
}){
  if(!aktif)return <>{children}</>;
  return <details id="rpl-detail-kaprodi" className={`v2-panel ${kontrol.lipat} ${styles.bagianLipat}`} open={terbuka}
    onToggle={event=>ubah(event.currentTarget.open)}>
    <summary>{judul}</summary><div className={styles.isiLipat}>{children}</div>
  </details>;
}

function isianDariMk(mk:Mk): Isian {
  return {jenis:mk.jenis??'',bukti:mk.bukti??'',sksLama:mk.sksLama?.toString()??'',
    nilai:mk.nilai??'',catatan:mk.catatan??''};
}

export const label: Record<string, string> = {
  draf: 'Draf pengajuan', validasi_biaya_pendaftaran: 'Validasi biaya pendaftaran',
  menunggu_berkas: 'Menunggu berkas RPL', verifikasi_berkas: 'Pemeriksaan berkas',
  revisi_berkas: 'Perbaikan berkas', asesmen: 'Asesmen Kaprodi',
  menunggu_pengelola: 'Menunggu Pengelola RPL',
  hasil_kaprodi: 'Hasil kembali ke Pengelola RPL',
  hasil_admisi: 'Hasil siap disampaikan oleh Admisi', menunggu_tanggapan: 'Menunggu tanggapan calon',
  peninjauan: 'Peninjauan ulang', disetujui: 'Hasil disetujui',
  tagihan_registrasi: 'Tagihan registrasi', lunas: 'Registrasi lunas', nim_terbit: 'NIM terbit',
};

export function RplWorkspace({peran, nimUrl = '/admin/nim', pengajuanId}: {peran: Peran; nimUrl?: string; pengajuanId?: string}) {
  const db = useMemo(createPmbClient, []);
  const [daftar, setDaftar] = useState<Pengajuan[]>([]);
  const [asalKampus,setAsalKampus]=useState<Record<string,string|null>>({});
  const [dipilih, setDipilih] = useState('');
  const [draf, setDraf] = useState<Draf | null>(null);
  const [statusDraf,setStatusDraf]=useState<'memuat'|'siap'|'gagal'>('memuat');
  const urutanDraf=useRef(0);
  const [isian, setIsian] = useState<Record<string, Isian>>({});
  const [editBaris,setEditBaris]=useState<Record<string,boolean>>({});
  const [umpanBaris, setUmpanBaris] = useState<Record<string,{sukses:boolean;pesan:string}>>({});
  const [cariMk,setCariMk]=useState('');
  const [semesterMk,setSemesterMk]=useState('');
  const [statusMk,setStatusMk]=useState('');
  const [konfirmasiSisa,setKonfirmasiSisa]=useState(false);
  const [tujuanGanti,setTujuanGanti]=useState<string|null>(null);
  const [detailTerbuka,setDetailTerbuka]=useState(false);
  const [halamanMk,setHalamanMk]=useState(1);
  const [cariPengajuan,setCariPengajuan]=useState('');
  const [halamanPengajuan,setHalamanPengajuan]=useState(1);
  const [komentar, setKomentar] = useState('');
  const [alasan, setAlasan] = useState('');
  const [sibuk, setSibuk] = useOrbitBusy('Memproses pengajuan RPL…');
  const [pesan, setPesan] = useState('');
  const [galat, setGalat] = useState('');
  const pengajuan = daftar.find(item => item.id === dipilih);
  const hasilCariPengajuan=daftar.filter(item=>[item.nomor,item.nama,asalKampus[item.id],label[item.status]]
    .some(teks=>teks?.toLowerCase().includes(cariPengajuan.trim().toLowerCase())));
  const totalHalamanPengajuan=Math.max(1,Math.ceil(hasilCariPengajuan.length/10));
  const halamanAntrean=Math.min(halamanPengajuan,totalHalamanPengajuan);
  const awalAntrean=(halamanAntrean-1)*10;
  const drafAktif=draf?.pengajuanId===pengajuan?.id ? draf : null;
  const daftarMk=drafAktif?.mataKuliah??[];
  const belumDinilai=daftarMk.filter(mk=>!mk.tersimpan).length;
  const perubahanBelumDisimpan=Object.values(umpanBaris).some(item=>!item.sukses||item.pesan==='Belum disimpan');
  const ringkasan=daftarMk.reduce((total,mk)=>{
    if(!mk.tersimpan||!mk.jenis)return total;
    total.sksDiakui+=mk.sks;
    if(mk.bobot!=null){
      total.sksBernilai+=mk.sks;
      total.bobotTertimbang+=Math.round(Number(mk.bobot)*100)*mk.sks;
    }
    return total;
  },{sksDiakui:0,sksBernilai:0,bobotTertimbang:0});
  const nilaiResmi=drafAktif?.skalaNilai??[];
  const semesterTersedia=[...new Set(daftarMk.flatMap(mk=>mk.semester===null?[]:[mk.semester]))].sort((a,b)=>a-b);
  const filterMk=daftarMk.filter(mk=>(!semesterMk||String(mk.semester)===semesterMk)&&
    (!statusMk||(statusMk==='diakui'?mk.tersimpan&&!!mk.jenis:!mk.tersimpan))&&
    (mk.kode+' '+mk.nama).toLowerCase().includes(cariMk.trim().toLowerCase()));
  const jumlahHalaman=Math.max(1,Math.ceil(filterMk.length/10));
  const halaman=Math.min(halamanMk,jumlahHalaman);
  const mkTampil=filterMk.slice((halaman-1)*10,halaman*10);

  const muat = useCallback(async () => {
    const {data, error} = await db.rpc('rpl_daftar_pengajuan');
    if (error) {setGalat('Data RPL belum tersedia. Periksa aktivasi dan akses akun.'); return;}
    const rows = (Array.isArray(data) ? data : []) as Pengajuan[];
    setDaftar(rows);
    setDipilih(current => pengajuanId ? rows.find(row=>row.id===pengajuanId)?.id??'' :
      rows.some(row=>row.id===current)?current:peran==='kaprodi'?'':rows[0]?.id??'');
  }, [db,pengajuanId,peran]);
  useEffect(() => {void muat();}, [muat]);
  useEffect(()=>{
    if(peran!=='kaprodi')return;
    let aktif=true;
    void db.rpc('rpl_asal_kampus_kaprodi').then(({data,error})=>{
      if(!aktif)return;
      if(error){setGalat(error.message);return;}
      setAsalKampus(Object.fromEntries(((data??[]) as {id:string;institusi_asal:string|null}[])
        .map(item=>[item.id,item.institusi_asal])));
    });
    return ()=>{aktif=false};
  },[db,peran]);

  const muatDraf = useCallback(async (id: string) => {
    const urutan=++urutanDraf.current;
    setStatusDraf('memuat');
    const {data, error} = await db.rpc('rpl_draf_asesmen', {p_pengajuan: id});
    if(urutan!==urutanDraf.current)return;
    setStatusDraf(error?'gagal':'siap');
    if (error || !data || typeof data !== 'object') {setDraf(null); return;}
    const value = data as Draf;
    setDraf(value);
    setIsian(Object.fromEntries(value.mataKuliah.map(mk=>[mk.id,isianDariMk(mk)])));
    setEditBaris({});
    setUmpanBaris({});
  }, [db]);
  useEffect(() => {if (peran === 'kaprodi' && pengajuan?.status === 'asesmen') void muatDraf(pengajuan.id);
    else {++urutanDraf.current;setDraf(null);}}, [peran, pengajuan?.id, pengajuan?.status, muatDraf]);

  function pilihPengajuan(id:string,buangPerubahan=false){
    if(id===dipilih){setDetailTerbuka(before=>!before);return;}
    if(!buangPerubahan&&perubahanBelumDisimpan){
      setTujuanGanti(id);
      setDetailTerbuka(true);
      return;
    }
    setDipilih(id);
    ++urutanDraf.current;
    setDraf(null);
    setStatusDraf('memuat');
    setPesan('');
    setGalat('');
    setKomentar('');
    setUmpanBaris({});
    setCariMk('');
    setSemesterMk('');
    setStatusMk('');
    setHalamanMk(1);
    setKonfirmasiSisa(false);
    setTujuanGanti(null);
    setDetailTerbuka(true);
  }

  async function simpanBaris(mk:Mk,isi:Isian){
    if(!drafAktif)return;
    if(isi.jenis&&!nilaiResmi.includes(isi.nilai)){
      setUmpanBaris(before=>({...before,[mk.id]:{sukses:false,pesan:'Pilih nilai dari skala resmi yang aktif.'}}));
      return;
    }
    setSibuk(true);
    setUmpanBaris(before=>({...before,[mk.id]:{sukses:true,pesan:'Menyimpan…'}}));
    try {
      const nilaiBaru:Mk={...mk,tersimpan:true,jenis:isi.jenis==='transfer'||isi.jenis==='perolehan'?isi.jenis:null,
        bukti:isi.jenis?isi.bukti.trim():null,sksLama:isi.jenis&&isi.sksLama!==''?Number(isi.sksLama):null,
        nilai:isi.jenis?isi.nilai.trim():null,catatan:isi.catatan.trim()||null};
      const {data,error}=await db.rpc('rpl_simpan_penilaian_dan_bobot',{
        p_asesmen:drafAktif.asesmenId,p_mata_kuliah:mk.id,p_jenis:nilaiBaru.jenis,
        p_bukti:nilaiBaru.bukti,p_sks_lama:nilaiBaru.sksLama,p_nilai:nilaiBaru.nilai,p_catatan:nilaiBaru.catatan,
      });
      if(!error){
        nilaiBaru.bobot=(data as {bobot:number|null}).bobot;
        setDraf(before=>before?.asesmenId===drafAktif.asesmenId
          ? {...before,mataKuliah:before.mataKuliah.map(item=>item.id===mk.id?nilaiBaru:item)}:before);
        setIsian(before=>({...before,[mk.id]:isianDariMk(nilaiBaru)}));
        setEditBaris(before=>({...before,[mk.id]:false}));
      }
      setUmpanBaris(before=>({...before,[mk.id]:{sukses:!error,pesan:error?.message??'Tersimpan'}}));
    } catch {
      setUmpanBaris(before=>({...before,[mk.id]:{sukses:false,pesan:'Penilaian belum dapat disimpan.'}}));
    } finally {setSibuk(false);}
  }

  async function tindakan(nama: string, args: Record<string, unknown>, sukses: string) {
    setSibuk(true); setPesan(''); setGalat('');
    try {
      const {error} = await db.rpc(nama, args);
      if (error) throw error;
      setPesan(sukses);
      await muat();
      if (peran === 'kaprodi' && dipilih) await muatDraf(dipilih);
    } catch (error) {setGalat(error&&typeof error==='object'&&'message' in error ? String(error.message) : 'Tindakan belum dapat disimpan.');}
    finally {setSibuk(false);}
  }
  async function bukaTranskrip(id: string,unduh=false) {
    setSibuk(true); setGalat('');
    try {
      const {data: {session}} = await db.auth.getSession();
      if (!session?.access_token) throw new Error('Silakan masuk kembali.');
      const response = await fetch(`/api/rpl/transkrip?asesmen=${encodeURIComponent(id)}`,
        {headers: {Authorization: `Bearer ${session.access_token}`}, cache: 'no-store'});
      if (!response.ok) throw new Error('Transkrip belum dapat dibuka.');
      const url = URL.createObjectURL(await response.blob());
      if(unduh){
        const tautan=document.createElement('a');
        tautan.href=url;
        tautan.download=`hasil-rpl-${pengajuan?.nomor??'calon'}-v${pengajuan?.versi_terakhir??1}.pdf`;
        document.body.append(tautan);
        tautan.click();
        tautan.remove();
      } else window.open(url, '_blank', 'noopener,noreferrer');
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {setGalat(error instanceof Error ? error.message : 'Transkrip belum dapat dibuka.');}
    finally {setSibuk(false);}
  }

  return <main className="v2-main"><h1>{peran==='kaprodi'?'Asesmen RPL':'Rekognisi Pembelajaran Lampau'}</h1>
    {peran!=='kaprodi'&&<p>Proses RPL mengikuti pendaftaran PMB dan hasil akademik yang ditetapkan Kaprodi.</p>}
    {galat && <p role="alert" className="v2-error">{galat}</p>}
    {pesan && <p role="status" className="v2-info">{pesan}</p>}
    <section className="v2-panel"><h2>Pengajuan</h2>
      {!daftar.length ? <p>{peran==='calon'?'Pengajuan RPL tersedia setelah Admin memeriksa pembayaran dan syarat awal di PMB.':'Belum ada pengajuan RPL yang dapat diakses.'}</p> : <>
        {peran==='kaprodi'&&<>
          <label>Cari pengajuan <input type="search" placeholder="Nomor PMB, nama, kampus asal, atau status" value={cariPengajuan}
            onChange={e=>{setCariPengajuan(e.target.value);setHalamanPengajuan(1)}}/></label>
          <div className="v2-scroll"><table className={`portal-responsive-table ${styles.antrean}`} aria-label="Daftar pengajuan RPL Kaprodi">
            <thead><tr><th scope="col">No.</th><th scope="col">No. PMB</th><th scope="col">Nama calon</th><th scope="col">Perguruan tinggi asal</th>
              <th scope="col">Status</th><th scope="col">Tindakan</th></tr></thead>
            <tbody>{hasilCariPengajuan.length===0&&<tr><td colSpan={6}>Pengajuan tidak ditemukan.</td></tr>}
              {hasilCariPengajuan.slice(awalAntrean,awalAntrean+10).map((item,i)=><tr key={item.id} data-dipilih={item.id===dipilih}>
                <td data-label="No.">{awalAntrean+i+1}</td><td data-label="No. PMB">{item.nomor??'—'}</td>
                <th scope="row" data-label="Nama calon">{item.id===dipilih?item.nama??'—':
                  <button type="button" className={styles.namaPengajuan} disabled={sibuk} onClick={()=>pilihPengajuan(item.id)}>{item.nama??item.nomor??'Pengajuan'}</button>}</th>
                <td data-label="Perguruan tinggi asal">{asalKampus[item.id]||'—'}</td>
                <td data-label="Status">{label[item.status]??item.status}</td>
                <td data-label="Tindakan"><button type="button" disabled={sibuk}
                  aria-expanded={item.id===dipilih&&detailTerbuka}
                  aria-controls={item.id===dipilih?'rpl-detail-kaprodi':undefined}
                  onClick={()=>pilihPengajuan(item.id)}>{item.id===dipilih&&detailTerbuka?'Lipat':'Buka'}</button></td>
              </tr>)}</tbody>
          </table></div>
          <div className={styles.navigasi}>
            <span>{hasilCariPengajuan.length} pengajuan · Halaman {halamanAntrean} dari {totalHalamanPengajuan}</span>
            {totalHalamanPengajuan>1&&<div>
              <button type="button" disabled={halamanAntrean<=1} onClick={()=>setHalamanPengajuan(halamanAntrean-1)}>Sebelumnya</button>
              <button type="button" disabled={halamanAntrean>=totalHalamanPengajuan} onClick={()=>setHalamanPengajuan(halamanAntrean+1)}>Berikutnya</button>
            </div>}
          </div>
        </>}
        {peran==='pengelola'&&!pengajuanId&&<label>Pilih pengajuan <select disabled={sibuk} value={dipilih} onChange={e=>pilihPengajuan(e.target.value)}>
          {daftar.map(item => <option key={item.id} value={item.id}>{item.nomor ?? 'Draf'} · {item.nama ?? item.kode_prodi} · {label[item.status] ?? item.status}</option>)}
        </select></label>}
        {peran==='kaprodi'&&!pengajuan&&<p>Pilih nama calon atau klik Buka untuk melihat asesmen.</p>}
        {peran!=='kaprodi' && pengajuan && <p><strong>{pengajuan.nomor ?? 'Draf RPL'}</strong> · {pengajuan.kode_prodi} · {label[pengajuan.status] ?? pengajuan.status}
          {pengajuan.versi_terakhir ? ` · Versi hasil ${pengajuan.versi_terakhir}` : ''}</p>}
        {peran === 'calon' && pengajuan && ['tagihan_registrasi','lunas','nim_terbit'].includes(pengajuan.status) &&
          <p>Lanjutkan melalui <a href="/calon/tagihan">tagihan PMB</a> dan <a href="/calon/registrasi">registrasi serta NIM</a>.</p>}
      </>}
    </section>
    <DetailKaprodi aktif={peran==='kaprodi'&&!!pengajuan} terbuka={detailTerbuka} ubah={setDetailTerbuka}
      judul={`Detail asesmen · ${pengajuan?.nomor??'—'} · ${pengajuan?.nama??'Calon'}`}>
    {tujuanGanti!==null&&<div className={kontrol.aksi}>
      <span>Buang perubahan yang belum disimpan dan buka calon lain?</span>
      <button type="button" disabled={sibuk} onClick={()=>pilihPengajuan(tujuanGanti,true)}>Buang perubahan</button>
      <button type="button" onClick={()=>setTujuanGanti(null)}>Lanjut edit</button>
    </div>}
    {(peran==='admisi'||peran==='pengelola')&&pengajuan?.status==='menunggu_pengelola'&&
      <RplPengelolaPanel key={`pengelola-${pengajuan.id}`} id={pengajuan.id} onChange={muat}/>}
    {pengajuan&&(peran==='calon'||peran==='kaprodi'||peran==='admisi'&&pengajuan.status!=='menunggu_pengelola')&&
      <RplJadwalWawancara key={`jadwal-${pengajuan.id}`} id={pengajuan.id} status={pengajuan.status}/>}
    {pengajuan?.asesmen_id_hasil && !(peran==='calon'&&['hasil_kaprodi','hasil_admisi'].includes(pengajuan.status)) &&
      <section className="v2-panel"><h2>{peran==='kaprodi'&&pengajuan.status==='asesmen'?'Hasil sebelumnya':'Hasil asesmen'}</h2>
      {pengajuan.status==='hasil_kaprodi'&&<p role="status">Hasil tersimpan dan kembali ke Pengelola RPL.</p>}
      {peran==='admisi'&&pengajuan.status==='hasil_admisi'&&<p role="status"><strong>Hasil siap disampaikan kepada calon.</strong> Periksa hasil sebelum mengirim.</p>}
      {peran==='admisi'&&pengajuan.status==='menunggu_tanggapan'&&<p role="status"><strong>Sudah disampaikan kepada calon.</strong> Menunggu persetujuan atau permintaan peninjauan.</p>}
      <div className={kontrol.aksi}>
      <button type="button" disabled={sibuk} onClick={() => void bukaTranskrip(pengajuan.asesmen_id_hasil!,peran==='calon')}>
        {peran==='calon'?'Unduh transkrip PDF':'Buka transkrip PDF'}</button>
      {peran === 'calon' && pengajuan.status === 'menunggu_tanggapan' &&
        <button type="button" className="v2-primary" disabled={sibuk} onClick={() => {if(!window.confirm(`Setujui hasil asesmen versi ${pengajuan.versi_terakhir} untuk pendaftaran ${pengajuan.nomor}? Persetujuan Anda akan dicatat dan Admin dapat menerbitkan tagihan registrasi.`))return; void tindakan('rpl_tanggapi_hasil',
          {p_pengajuan: pengajuan.id, p_asesmen: pengajuan.asesmen_id_hasil, p_keputusan: 'setuju', p_alasan: null},
          'Persetujuan hasil tersimpan.')}}>Setuju hasil versi {pengajuan.versi_terakhir}</button>}
      {(peran==='pengelola'||peran==='admisi')&&pengajuan.status==='hasil_kaprodi'&&
        <button type="button" className="v2-primary" disabled={sibuk}
          onClick={()=>void tindakan('rpl_serahkan_hasil_admisi',{p_asesmen:pengajuan.asesmen_id_hasil},'Hasil diserahkan ke Admisi.')}>Serahkan hasil ke Admisi</button>}
      {peran === 'admisi' && pengajuan.status === 'hasil_admisi' && <button type="button" className="v2-primary" disabled={sibuk}
        onClick={() => void tindakan('rpl_sampaikan_hasil', {p_asesmen: pengajuan.asesmen_id_hasil}, 'Hasil disampaikan kepada calon.')}>Sampaikan hasil ke calon</button>}
      </div>
      <BagianLipat judul="Rincian hasil penyetaraan" buka={peran==='calon'||peran==='pengelola'||pengajuan.status==='hasil_admisi'}>
        <RplHasilBaca key={`${pengajuan.asesmen_id_hasil}-${pengajuan.status}`} id={pengajuan.asesmen_id_hasil}/>
      </BagianLipat>
      {peran === 'calon' && pengajuan.status === 'menunggu_tanggapan' && <BagianLipat judul="Ajukan peninjauan">
        <label>Alasan peninjauan <span aria-hidden="true">*</span><textarea required aria-describedby="petunjuk-peninjauan" value={alasan} onChange={e => setAlasan(e.target.value)}/></label><small id="petunjuk-peninjauan">Jelaskan bagian hasil yang ingin ditinjau. Untuk mengaktifkan Kirim peninjauan, isi minimal 1 karakter selain spasi.</small>
        <div className={`${kontrol.aksi} ${styles.aksiPeninjauan}`}><button type="button" disabled={sibuk || !alasan.trim()} onClick={() => void tindakan('rpl_tanggapi_hasil',
          {p_pengajuan: pengajuan.id, p_asesmen: pengajuan.asesmen_id_hasil, p_keputusan: 'peninjauan', p_alasan: alasan.trim()},
          'Permintaan peninjauan tersimpan.')}>Kirim peninjauan</button></div>
      </BagianLipat>}
    </section>}
    {peran === 'admisi' && pengajuan && pengajuan.status!=='menunggu_pengelola' &&
      <BagianLipat key={`pemeriksaan-${pengajuan.id}`} judul="Pemeriksaan Admisi dan registrasi" judulPanel
        buka={['verifikasi_berkas','revisi_berkas','peninjauan','disetujui','tagihan_registrasi','lunas'].includes(pengajuan.status)}>
      <RplAdminReview id={pengajuan.id}
      pendaftaranId={pengajuan.pendaftaran_id} nomor={pengajuan.nomor} namaCalon={pengajuan.nama}
      status={pengajuan.status} prodi={pengajuan.kode_prodi} nimUrl={nimUrl} onChange={muat}/></BagianLipat>}
    {pengajuan&&<BagianLipat judul={peran==='kaprodi'?'Dokumen sumber calon':'Berkas pendaftaran awal'} buka={peran==='kaprodi'}>
      <RplDokumenKaprodi key={pengajuan.id} id={pengajuan.id}/>
    </BagianLipat>}
    {peran === 'kaprodi' && pengajuan?.status === 'asesmen' && <div className={styles.meja}>
      <section className={`v2-panel ${styles.panel}`}><h2>Penyetaraan mata kuliah{drafAktif ? ` · Versi ${drafAktif.versi}` : ''}</h2>
      {statusDraf==='memuat'?<p role="status">Memuat draf asesmen…</p>:statusDraf==='gagal'?<div className={kontrol.aksi}>
        <span role="alert">Draf asesmen gagal dimuat.</span><button type="button" onClick={()=>void muatDraf(pengajuan.id)}>Muat ulang</button>
      </div>:!drafAktif ? <button type="button" className="v2-primary" disabled={sibuk} onClick={() => void tindakan('rpl_buat_draf_asesmen',
        {p_pengajuan: pengajuan.id}, 'Draf asesmen dibuat.')}>Buat draf asesmen</button> : <>
        <p>Versi {drafAktif.versi} · {drafAktif.sksDasar} SKS dasar · {daftarMk.length} mata kuliah</p>
        <dl className={styles.ringkasan} aria-label="Ringkasan dari penilaian tersimpan">
          <div><dt>SKS diakui</dt><dd>{ringkasan.sksDiakui} SKS</dd></div>
          <div><dt>SKS masih harus diambil</dt><dd>{Math.max(0,drafAktif.sksDasar-ringkasan.sksDiakui)} SKS</dd></div>
          <div><dt>IPK sementara</dt><dd>{ringkasan.sksBernilai?formatIpk.format(Math.round(ringkasan.bobotTertimbang/ringkasan.sksBernilai)/100):'—'}</dd></div>
        </dl>
        {ringkasan.sksDiakui>drafAktif.sksDasar&&<p className="v2-error">SKS diakui melebihi SKS dasar. Tinjau kembali penilaian.</p>}
        {!nilaiResmi.length&&<p className="v2-info">Skala nilai resmi belum tersedia. Muat ulang draf setelah Admin menyiapkannya.</p>}
        <div className={styles.filter}>
          <label>Cari mata kuliah <input type="search" placeholder="Kode atau nama MK" value={cariMk}
            onChange={e=>{setCariMk(e.target.value);setHalamanMk(1)}}/></label>
          <label>Semester <select value={semesterMk} onChange={e=>{setSemesterMk(e.target.value);setHalamanMk(1)}}>
            <option value="">Semua semester</option>
            {semesterTersedia.map(semester=><option key={semester} value={semester}>Semester {semester}</option>)}
          </select></label>
          <label>Status mata kuliah <select value={statusMk} onChange={e=>{setStatusMk(e.target.value);setHalamanMk(1)}}>
            <option value="">Semua penilaian</option><option value="diakui">MK diakui</option>
            <option value="belum">Belum dinilai</option>
          </select></label>
        </div>
        <div className={`v2-scroll ${styles.gulung}`} role="region" tabIndex={0} aria-label="Tabel penyetaraan mata kuliah">
          <table className={styles.tabel}>
            <colgroup><col className={styles.nomor}/><col className={styles.tujuan}/><col className={styles.sks}/>
              <col className={styles.bukti}/><col className={styles.sks}/><col className={styles.nilai}/>
              <col className={styles.keputusan}/><col className={styles.catatan}/><col className={styles.simpan}/></colgroup>
            <thead><tr><th rowSpan={2} scope="col">No.</th><th colSpan={2} scope="colgroup">Kurikulum tujuan</th>
              <th colSpan={3} scope="colgroup">Pembelajaran asal</th><th colSpan={3} scope="colgroup">Penilaian Kaprodi</th></tr>
              <tr>{['Mata kuliah','SKS','Mata kuliah asal / bukti','SKS asal','Nilai','Keputusan','Catatan','Tindakan']
                .map(judul=><th key={judul} scope="col">{judul}</th>)}</tr></thead>
            <tbody>{mkTampil.length===0&&<tr><td colSpan={9}>Mata kuliah tidak ditemukan.</td></tr>}
              {mkTampil.map((mk,i)=>{
                const isi=isian[mk.id]??isianDariMk(mk);
                const umpan=umpanBaris[mk.id];
                const bisaEdit=!mk.tersimpan||editBaris[mk.id];
                function ubah(patch:Partial<Isian>){
                  setIsian(before=>({...before,[mk.id]:{...isi,...patch}}));
                  setUmpanBaris(before=>({...before,[mk.id]:{sukses:true,pesan:'Belum disimpan'}}));
                }
                function batal(){
                  setIsian(before=>({...before,[mk.id]:isianDariMk(mk)}));
                  setEditBaris(before=>({...before,[mk.id]:false}));
                  setUmpanBaris(before=>{const next={...before};delete next[mk.id];return next});
                  setGalat('');
                }
                const terkunci=sibuk||!bisaEdit||!isi.jenis;
                return <tr key={mk.id} data-tersimpan={mk.tersimpan&&!bisaEdit}>
                  <td className={styles.angka} data-label="No.">{(halaman-1)*10+i+1}</td>
                  <th scope="row" data-label="Mata kuliah tujuan"><span className={styles.kode}>{mk.kode}{mk.semester!==null&&` · Sem. ${mk.semester}`}</span>{mk.nama}</th>
                  <td className={styles.angka} data-label="SKS tujuan">{mk.sks}</td>
                  <td data-label="Mata kuliah asal atau bukti"><input aria-label={`Mata kuliah asal atau bukti ${mk.kode}`} placeholder="Nama MK atau bukti" value={isi.bukti} disabled={terkunci}
                    onChange={e=>ubah({bukti:e.target.value})}/></td>
                  <td data-label="SKS asal"><input aria-label={`SKS asal ${mk.kode}`} type="number" min="0" value={isi.sksLama} disabled={terkunci}
                    onChange={e=>ubah({sksLama:e.target.value})}/></td>
                  <td data-label="Nilai"><select aria-label={`Nilai ${mk.kode}`} value={isi.nilai} disabled={terkunci||!nilaiResmi.length}
                    onChange={e=>ubah({nilai:e.target.value})}>
                    <option value="">—</option>
                    {isi.nilai&&!nilaiResmi.includes(isi.nilai)&&<option value={isi.nilai} disabled>{isi.nilai}</option>}
                    {nilaiResmi.map(nilai=><option key={nilai} value={nilai}>{nilai}</option>)}
                  </select></td>
                  <td data-label="Keputusan"><select aria-label={`Keputusan ${mk.kode}`} value={isi.jenis} disabled={sibuk||!bisaEdit} onChange={e=>ubah({jenis:e.target.value})}>
                    <option value="">Tidak tersetarakan</option><option value="transfer">Transfer SKS</option><option value="perolehan">Perolehan SKS</option>
                  </select></td>
                  <td data-label="Catatan"><input aria-label={`Catatan ${mk.kode}`} value={isi.catatan} disabled={sibuk||!bisaEdit} onChange={e=>ubah({catatan:e.target.value})}/></td>
                  <td data-label="Tindakan">
                    <div className={styles.aksiBaris}>{bisaEdit?<><button type="button" className={styles.ikonAksi} title="Simpan" disabled={sibuk} aria-label={`Simpan penilaian ${mk.kode}`}
                      onClick={()=>void simpanBaris(mk,isi)}><Save size={16} aria-hidden="true"/></button>
                      {(mk.tersimpan||umpan)&&<button type="button" disabled={sibuk} aria-label={`Batalkan edit ${mk.kode}`} onClick={batal}>Batal</button>}</>:
                      <button type="button" className={styles.ikonAksi} title="Edit" disabled={sibuk} aria-label={`Edit penilaian ${mk.kode}`}
                        onClick={()=>setEditBaris(before=>({...before,[mk.id]:true}))}><Pencil size={16} aria-hidden="true"/></button>}</div>
                    {umpan?<small role={umpan.sukses?'status':'alert'} className={umpan.sukses?undefined:'v2-error'}>{umpan.pesan}</small>:
                      mk.tersimpan&&!bisaEdit&&<small>Tersimpan</small>}</td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        <div className={styles.navigasi}>
          <span>{filterMk.length} mata kuliah · Halaman {halaman} dari {jumlahHalaman}</span>
          <div><button type="button" disabled={halaman<=1} onClick={()=>setHalamanMk(halaman-1)}>Sebelumnya</button>
            <button type="button" disabled={halaman>=jumlahHalaman} onClick={()=>setHalamanMk(halaman+1)}>Berikutnya</button></div>
        </div>
        <label>Komentar hasil <textarea value={komentar} onChange={e => setKomentar(e.target.value)}/></label>
        {belumDinilai>0&&<p>{belumDinilai} mata kuliah belum dinilai. Selesaikan penilaian sebelum menyerahkan hasil.</p>}
        {konfirmasiSisa&&belumDinilai>0&&<p>Simpan {belumDinilai} mata kuliah yang belum dinilai sebagai Tidak tersetarakan? Penilaian yang sudah tersimpan tetap berlaku.</p>}
        <div className={kontrol.aksi}>
          {belumDinilai>0&&(konfirmasiSisa?<><button type="button" disabled={sibuk||perubahanBelumDisimpan} onClick={async()=>{
            setKonfirmasiSisa(false);
            await tindakan('rpl_tandai_sisa_tidak_diakui',{p_asesmen:drafAktif.asesmenId},'Sisa mata kuliah tersimpan sebagai Tidak tersetarakan.');
          }}>Ya, simpan sebagai Tidak tersetarakan</button><button type="button" disabled={sibuk} onClick={()=>setKonfirmasiSisa(false)}>Batal</button></>:
            <button type="button" disabled={sibuk||perubahanBelumDisimpan} onClick={()=>setKonfirmasiSisa(true)}>Tandai sisa MK tidak tersetarakan</button>)}
          <button type="button" className="v2-primary" disabled={sibuk || !komentar.trim() || perubahanBelumDisimpan || belumDinilai>0}
            onClick={() => void tindakan('rpl_terbitkan_hasil',
            {p_asesmen: drafAktif.asesmenId, p_komentar: komentar.trim()}, 'Hasil asesmen tersimpan dan diserahkan ke Pengelola RPL.')}>Selesaikan dan serahkan ke Pengelola RPL</button>
        </div>
        {galat&&<p className="v2-error">{galat}</p>}
      </>}
    </section></div>}
    {peran!=='calon'&&pengajuan&&<BagianLipat key={`biodata-${pengajuan.id}`} judul="Biodata tambahan RPL" judulPanel>
      <RplBiodataSummary id={pengajuan.id}/>
    </BagianLipat>}
    {peran==='calon'&&pengajuan&&(pengajuan.asesmen_id_hasil?
      <BagianLipat key={pengajuan.id} judul="Data dan berkas calon" buka={pengajuan.status==='peninjauan'} judulPanel>
        <RplCandidateForm pengajuan={pengajuan.id} status={pengajuan.status} onChange={muat}/>
      </BagianLipat>:<RplCandidateForm key={pengajuan.id} pengajuan={pengajuan.id} status={pengajuan.status} onChange={muat}/>)}
    </DetailKaprodi>
  </main>;
}
