'use client';

import {useCallback, useEffect, useMemo, useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {LabelIsian} from '@/components/LabelIsian';
import {FileCheck2,UploadCloud} from 'lucide-react';

type Berkas = {id: string; jenis: string; kategori: string; versi: number; nama: string; status: string; catatan: string | null};
type Detail = {id: string; status: string; kasusA1: string | null; statusPerkawinan: string | null;
  kebangsaan: string | null; alamatKtp: string | null; kodePos: string | null; pendidikanTerakhir: string | null;
  institusiAsal: string | null; prodiAsal: string | null; tahunLulus: number | null;
  instansiPekerjaan: string | null; teleponRumah: string | null; teleponKantor: string | null;
  dasarRekognisi: string | null; riwayatPekerjaan: unknown[]; berkas: Berkas[]};
type Biodata = {kasus_a1: string; status_perkawinan: string; kebangsaan: string; alamat_ktp: string;
  kode_pos: string; pendidikan_terakhir: string; institusi_asal: string; prodi_asal: string;
  tahun_lulus: string; instansi_pekerjaan: string; telepon_rumah: string; telepon_kantor: string;
  dasar_rekognisi: string; riwayat_pekerjaan: unknown[]};
const kosong: Biodata = {kasus_a1: '', status_perkawinan: '', kebangsaan: 'WNI', alamat_ktp: '', kode_pos: '',
  pendidikan_terakhir: '', institusi_asal: '', prodi_asal: '', tahun_lulus: '', instansi_pekerjaan: '',
  telepon_rumah: '', telepon_kantor: '', dasar_rekognisi: '', riwayat_pekerjaan: []};
const a1: Record<string, string> = {lulusan: 'a1_ijazah', pindahan: 'a1_pindah', mengundurkan_diri: 'a1_pengunduran_diri'};
const namaA1: Record<string, string> = {a1_ijazah: 'A1 Ijazah', a1_pindah: 'A1 Surat pindah',
  a1_pengunduran_diri: 'A1 Surat pengunduran diri'};
const namaDokumen = [
  'Transkrip mata kuliah asal', 'Riwayat pekerjaan dan rincian tugas', 'Sertifikat kompetensi',
  'Lisensi atau sertifikat pengoperasian', 'Foto dan deskripsi pekerjaan', 'Buku harian',
  'Lembar tugas perusahaan', 'Dokumen analisis atau perancangan pekerjaan', 'Logbook',
  'Catatan pelatihan kerja', 'Keanggotaan asosiasi profesi', 'Referensi pemberi kerja atau supervisor',
  'Penghargaan industri', 'Penilaian kinerja', 'Dokumen relevan lain',
];

export function RplCandidateForm({pengajuan, status, onChange}: {pengajuan: string; status: string; onChange: () => Promise<void>}) {
  const db = useMemo(createPmbClient, []);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [form, setForm] = useState<Biodata>(kosong);
  const [files, setFiles] = useState<Record<string,File|null>>({});
  const [aturan, setAturan] = useState<{kode: string; nama: string; wajib: boolean; aktif: boolean; format_berkas: string[]}[]>([]);
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState('');
  const [galat, setGalat] = useState('');
  const muat = useCallback(async () => {
    const {data, error} = await db.rpc('rpl_detail_pengajuan', {p_pengajuan: pengajuan});
    if (error || !data) {setGalat('Detail pengajuan belum dapat dibuka.'); return;}
    const d = data as Detail;
    setDetail(d);
    setForm({kasus_a1: d.kasusA1 ?? '', status_perkawinan: d.statusPerkawinan ?? '',
      kebangsaan: d.kebangsaan ?? 'WNI', alamat_ktp: d.alamatKtp ?? '', kode_pos: d.kodePos ?? '',
      pendidikan_terakhir: d.pendidikanTerakhir ?? '', institusi_asal: d.institusiAsal ?? '',
      prodi_asal: d.prodiAsal ?? '', tahun_lulus: d.tahunLulus?.toString() ?? '',
      instansi_pekerjaan: d.instansiPekerjaan ?? '', telepon_rumah: d.teleponRumah ?? '',
      telepon_kantor: d.teleponKantor ?? '', dasar_rekognisi: d.dasarRekognisi ?? '',
      riwayat_pekerjaan: d.riwayatPekerjaan ?? []});
  }, [db, pengajuan]);
  useEffect(() => {void muat(); void db.rpc('rpl_daftar_syarat_berkas').then(({data}) => {
    if (Array.isArray(data)) setAturan(data);
  });}, [muat, status, db]);
  const ubah = (key: keyof Biodata, value: string) => setForm(before => ({...before, [key]: value}));
  async function jalankan(nama: string, args: Record<string, unknown>, sukses: string) {
    setSibuk(true); setGalat(''); setPesan('');
    try {
      const {error} = await db.rpc(nama, args);
      if (error) throw error;
      setPesan(sukses); await muat(); await onChange();
    } catch (error) {setGalat(error instanceof Error ? error.message : 'Tindakan gagal.');}
    finally {setSibuk(false);}
  }
  async function unggah(jenis:string) {
    const file=files[jenis];
    if (!file || !jenis) return;
    setSibuk(true); setGalat(''); setPesan('');
    try {
      const {data: {session}} = await db.auth.getSession();
      if (!session) throw new Error('Silakan masuk kembali.');
      const body = new FormData();
      body.set('berkas', file); body.set('pengajuan', pengajuan); body.set('jenis', jenis);
      body.set('kategori', status === 'peninjauan' ? 'susulan' : 'awal');
      const response = await fetch('/api/rpl/berkas', {method: 'POST', body,
        headers: {Authorization: `Bearer ${session.access_token}`}});
      const result = await response.json();
      if (!response.ok) throw new Error(result.pesan ?? 'Unggah gagal.');
      setFiles(before=>({...before,[jenis]:null})); setPesan('Berkas tersimpan.'); await muat();
    } catch (error) {setGalat(error instanceof Error ? error.message : 'Unggah gagal.');}
    finally {setSibuk(false);}
  }
  async function unduh(id: string) {
    const {data: {session}} = await db.auth.getSession();
    if (!session) {setGalat('Silakan masuk kembali.'); return;}
    const response = await fetch(`/api/rpl/berkas?id=${encodeURIComponent(id)}`,
      {headers: {Authorization: `Bearer ${session.access_token}`}, cache: 'no-store'});
    if (!response.ok) {setGalat('Berkas belum dapat diunduh.'); return;}
    const url = URL.createObjectURL(await response.blob()); window.open(url, '_blank', 'noopener,noreferrer');
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
  const terbaru = (detail?.berkas ?? []).filter(b => !detail?.berkas.some(x => x.kategori === b.kategori && x.jenis === b.jenis && x.versi > b.versi));
  return <section className="v2-panel"><h2>Data dan berkas calon</h2>
    {galat && <p role="alert" className="v2-error">{galat}</p>}{pesan && <p role="status" className="v2-info">{pesan}</p>}
    {status === 'validasi_biaya_pendaftaran' && <p>Menunggu Admin memeriksa pembayaran dan berkas awal pendaftaran. Formulir RPL terbuka setelah pemeriksaan selesai.</p>}
    {['menunggu_berkas','revisi_berkas'].includes(status) && <div className="v2-form pendaftaran-awal">
      <div className="pendaftaran-awal-judul"><h3>Biodata tambahan RPL</h3><p>Data pendaftaran PMB yang sudah ada tidak perlu diisi ulang.</p></div>
      <label>Kasus A1 <select value={form.kasus_a1} onChange={e => ubah('kasus_a1', e.target.value)}>
        <option value="">Pilih</option><option value="lulusan">Lulusan</option><option value="pindahan">Pindahan</option>
        <option value="mengundurkan_diri">Mengundurkan diri</option></select></label>
      <label>Status perkawinan <select value={form.status_perkawinan} onChange={e => ubah('status_perkawinan', e.target.value)}>
        <option value="">Pilih</option><option value="belum_kawin">Belum kawin</option><option value="kawin">Kawin</option>
        <option value="cerai_hidup">Cerai hidup</option><option value="cerai_mati">Cerai mati</option></select></label>
      {([['kebangsaan','Kebangsaan'],['alamat_ktp','Alamat KTP'],['kode_pos','Kode pos'],
        ['pendidikan_terakhir','Pendidikan terakhir'],['institusi_asal','Perguruan tinggi asal'],
        ['prodi_asal','Program studi asal'],['tahun_lulus','Tahun lulus'],['instansi_pekerjaan','Instansi pekerjaan'],
        ['telepon_rumah','Telepon rumah'],['telepon_kantor','Telepon kantor']] as [keyof Biodata,string][]).map(([key, title]) =>
        <LabelIsian key={key} petunjuk={key==='institusi_asal'?'Isi perguruan tinggi asal calon.':'Isi bila berlaku untuk riwayat RPL.'}>{title} <input value={String(form[key] ?? '')} onChange={e => ubah(key, e.target.value)}
          type={key === 'tahun_lulus' ? 'number' : 'text'}/></LabelIsian>)}
      <label>Dasar rekognisi <select value={form.dasar_rekognisi} onChange={e => ubah('dasar_rekognisi', e.target.value)}>
        <option value="">Pilih</option><option value="transfer">Transfer SKS</option>
        <option value="perolehan">Perolehan SKS</option><option value="keduanya">Keduanya</option></select></label>
      <label>Riwayat pekerjaan (satu pengalaman per baris)
        <textarea value={form.riwayat_pekerjaan.map(String).join('\n')}
          onChange={e => setForm(before => ({...before, riwayat_pekerjaan: e.target.value.split('\n').map(x => x.trim()).filter(Boolean)}))}/>
      </label>
      <button type="button" disabled={sibuk} onClick={() => void jalankan('rpl_simpan_biodata',
        {p_pengajuan: pengajuan, p_data: {...form, tahun_lulus: form.tahun_lulus || null}}, 'Biodata tersimpan.')}>Simpan biodata</button>
    </div>}
    {['menunggu_berkas','revisi_berkas','peninjauan'].includes(status) && <div className="pendaftaran-syarat">
      <h3>Berkas sesuai pilihan RPL</h3><p>A1 sesuai kasus wajib. A2 wajib untuk transfer SKS. Bukti lain mengikuti ketentuan; ukuran maksimum 6 MB.</p>
      <div className="pendaftaran-syarat-grid">{(status==='peninjauan'?
        [{kode:'bukti_tambahan',nama:'Bukti tambahan peninjauan',wajib:false,format_berkas:['application/pdf']}]:
        aturan.filter(item=>item.aktif&&(item.kode===a1[form.kasus_a1]||
          item.kode==='a2'&&['transfer','keduanya'].includes(form.dasar_rekognisi)||/^a(?:[3-9]|1[0-6])$/.test(item.kode)))
          .map(item=>({...item,wajib:item.wajib||item.kode===a1[form.kasus_a1]||item.kode==='a2'})))
        .map(item=><div className="pendaftaran-syarat-kartu" key={item.kode} data-selected={!!files[item.kode]}>
          <LabelIsian petunjuk={`${item.format_berkas.map(x=>x.split('/').at(-1)?.toUpperCase()).join(' / ')} · Maks. 6 MB.`}>
            <span className="pendaftaran-syarat-nama">{item.nama} {item.wajib?<span className="signup-wajib">*</span>:<span className="pendaftaran-syarat-opsional">(jika ada)</span>}</span>
            <input className="pendaftaran-file-input" type="file" accept={item.format_berkas.join(',')}
              aria-label={`Unggah ${item.nama}`} onChange={e=>setFiles(before=>({...before,[item.kode]:e.target.files?.[0]??null}))}/>
            <span className="pendaftaran-file-pilih">{files[item.kode]?<FileCheck2 size={24}/>:<UploadCloud size={24}/>}<span>{files[item.kode]?'Ganti berkas':'Pilih berkas'}</span>
              <span className="pendaftaran-file-nama">{files[item.kode]?.name??terbaru.find(b=>b.jenis===item.kode)?.nama??'Belum ada berkas dipilih'}</span></span>
          </LabelIsian>
          <button type="button" disabled={sibuk||!files[item.kode]} onClick={()=>void unggah(item.kode)}>Simpan berkas</button>
        </div>)}</div>
      {status !== 'peninjauan' && <button type="button" disabled={sibuk} onClick={() => void jalankan('rpl_lanjut_tahap',
        {p_pengajuan: pengajuan, p_tindakan: 'kirim_berkas', p_catatan: null}, 'Berkas dikirim untuk pemeriksaan.')}>Kirim berkas ke Admisi</button>}
    </div>}
    {!!terbaru.length && <div><h3>Berkas terbaru</h3><ul>{terbaru.map(b => <li key={b.id}>
      <button type="button" onClick={() => void unduh(b.id)}>{b.jenis.toUpperCase()} · {b.nama}</button>
      {' · '}{b.status}{b.catatan ? ` · ${b.catatan}` : ''}</li>)}</ul></div>}
  </section>;
}

