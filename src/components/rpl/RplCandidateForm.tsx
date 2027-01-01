'use client';

import {PemilihTahun} from '@/components/PemilihTahun';
import {useCallback, useEffect, useMemo, useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {LabelIsian} from '@/components/LabelIsian';
import {PilihanWilayah,type NilaiWilayah} from '@/components/PilihanWilayah';
import styles from './RplCandidateForm.module.css';
import {RplTabelBerkas,type BarisBerkas} from './RplTabelBerkas';
import {useOrbitBusy} from '@/components/OrbitDot';
import {kabarkanPerkembanganCalon} from '@/lib/perkembangan-calon';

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
const pendidikan=['SMA/K/MA sederajat','D1','D2','D3','D4','S1','S2','Lainnya'];
const formatTelepon=/^\+[1-9][0-9]{7,14}$/;
const petunjukTelepon='Gunakan format internasional, misalnya +62274555123 atau +628123456789. Kosongkan jika tidak ada.';

export function RplCandidateForm({pengajuan, status, onChange}: {pengajuan: string; status: string; onChange: () => Promise<void>}) {
  const db = useMemo(createPmbClient, []);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [form, setForm] = useState<Biodata>(kosong);
  const [editBiodata,setEditBiodata]=useState(false);
  const [wilayah,setWilayah]=useState<NilaiWilayah>({provinsi:'',kabupaten:'',kecamatan:'',desa_kelurahan:''});
  const [kampus,setKampus]=useState<{kode:string;nama:string;provinsi:string;kabupaten:string}[]>([]);
  const [kampusDipilih,setKampusDipilih]=useState(true);
  const [files, setFiles] = useState<Record<string,File|null>>({});
  const [hasilUnggah,setHasilUnggah]=useState<Record<string,{status:'saving'|'success'|'error';pesan:string}>>({});
  const [koreksiJenis,setKoreksiJenis]=useState('');
  const [aturan, setAturan] = useState<{kode: string; nama: string; wajib: boolean; aktif: boolean; format_berkas: string[]}[]>([]);
  const [sibuk, setSibuk] = useOrbitBusy('Menyimpan data RPL…');
  const [pesan, setPesan] = useState('');
  const [galat, setGalat] = useState('');
  const [teleponDiperiksa,setTeleponDiperiksa]=useState<Record<string,boolean>>({});
  const [hasilBiodata,setHasilBiodata]=useState<{status:'idle'|'saving'|'success'|'error';pesan:string}>({status:'idle',pesan:''});
  const muat = useCallback(async (biodata=true) => {
    const {data, error} = await db.rpc('rpl_detail_pengajuan', {p_pengajuan: pengajuan});
    if (error || !data) {setGalat('Detail pengajuan belum dapat dibuka.'); return;}
    const d = data as Detail;
    setDetail(d);
    if(!biodata)return;
    setEditBiodata(![d.kasusA1,d.statusPerkawinan,d.kebangsaan,d.alamatKtp,d.pendidikanTerakhir,d.institusiAsal].some(v=>v?.trim()));
    const alamat=(d.alamatKtp??'').split('\n');
    setWilayah({provinsi:alamat[1]??'',kabupaten:alamat[2]??'',kecamatan:alamat[3]??'',desa_kelurahan:alamat[4]??''});
    setForm({kasus_a1: d.kasusA1 ?? '', status_perkawinan: d.statusPerkawinan ?? '',
      kebangsaan: d.kebangsaan ?? 'WNI', alamat_ktp: alamat[0]??'', kode_pos: d.kodePos ?? '',
      pendidikan_terakhir: d.pendidikanTerakhir ?? '', institusi_asal: d.institusiAsal ?? '',
      prodi_asal: d.prodiAsal ?? '', tahun_lulus: d.tahunLulus?.toString() ?? '',
      instansi_pekerjaan: d.instansiPekerjaan ?? '', telepon_rumah: d.teleponRumah ?? '',
      telepon_kantor: d.teleponKantor ?? '', dasar_rekognisi: d.dasarRekognisi ?? '',
      riwayat_pekerjaan: d.riwayatPekerjaan ?? []});
  }, [db, pengajuan]);
  useEffect(() => {void muat(); void db.rpc('rpl_daftar_syarat_berkas').then(({data}) => {
    if (Array.isArray(data)) setAturan(data);
  });}, [muat, status, db]);
  useEffect(()=>{
    if(kampusDipilih||form.institusi_asal.trim().length<3){setKampus([]);return;}
    let aktif=true;const timer=setTimeout(()=>{const teks=form.institusi_asal.trim().replace(/[%_,]/g,'');
      void db.from('perguruan_tinggi_pmb').select('kode,nama,provinsi,kabupaten').ilike('nama',`%${teks}%`).order('nama').limit(8)
        .then(({data})=>{if(aktif)setKampus(data??[])});
    },250);return()=>{aktif=false;clearTimeout(timer)};
  },[db,form.institusi_asal,kampusDipilih]);
  const ubah = (key: keyof Biodata, value: string) => {
    setForm(before => ({...before, [key]: value}));setHasilBiodata({status:'idle',pesan:''});
  };
  async function jalankan(nama: string, args: Record<string, unknown>, sukses: string) {
    const biodata=nama==='rpl_simpan_biodata';
    if(nama==='rpl_simpan_biodata'){
      if(form.tahun_lulus && (!/^\d{4}$/.test(form.tahun_lulus) || Number(form.tahun_lulus)<1900)){
        const pesan='Isi tahun lulus dengan empat angka, mulai 1900.';
        setGalat(pesan);setHasilBiodata({status:'error',pesan});return;
      }
      setTeleponDiperiksa({telepon_rumah:true,telepon_kantor:true});
      if([form.telepon_rumah,form.telepon_kantor].some(n=>n.trim()&&!formatTelepon.test(n.trim()))){
        const pesan='Periksa nomor telepon rumah dan kantor. '+petunjukTelepon;
        setGalat(pesan);setHasilBiodata({status:'error',pesan});return;
      }
    }
    if(biodata)setHasilBiodata({status:'saving',pesan:'Menyimpan biodata…'});
    setSibuk(true); setGalat(''); setPesan('');
    try {
      const {error} = await db.rpc(nama, args);
      if (error) throw error;
      kabarkanPerkembanganCalon();
      if(biodata){setEditBiodata(false);setHasilBiodata({status:'success',pesan:'Biodata berhasil disimpan. Pilih Edit biodata jika ingin mengubahnya. Pengajuan belum dikirim ke Admisi.'});}
      setPesan(sukses); await muat(); await onChange();
    } catch (error) {
      const pesan=error&&typeof error==='object'&&'message' in error?String(error.message):'Tindakan gagal.';
      setGalat(pesan);if(biodata)setHasilBiodata({status:'error',pesan});
    }
    finally {setSibuk(false);}
  }
  async function unggah(jenis:string) {
    const file=files[jenis];
    if (!file || !jenis) return;
    setSibuk(true); setGalat(''); setPesan('');
    setHasilUnggah(before=>({...before,[jenis]:{status:'saving',pesan:'Menyimpan berkas…'}}));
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
      setFiles(before=>({...before,[jenis]:null})); setPesan('Berkas tersimpan.');
      setHasilUnggah(before=>({...before,[jenis]:{status:'success',pesan:`Berkas tersimpan: ${file.name}`}}));
      await muat(false);
      setKoreksiJenis('');
    } catch (error) {
      const pesan=error instanceof Error ? error.message : 'Unggah gagal.';
      setGalat(pesan);setHasilUnggah(before=>({...before,[jenis]:{status:'error',pesan}}));
    }
    finally {setSibuk(false);}
  }
  const terbaru = (detail?.berkas ?? []).filter(b => !detail?.berkas.some(x => x.kategori === b.kategori && x.jenis === b.jenis && x.versi > b.versi));
  const dapatAwal=['menunggu_berkas','revisi_berkas'].includes(status);
  const susulan=status==='peninjauan';
  const baris:BarisBerkas[]=terbaru.map(b=>({kode:b.jenis,nama:aturan.find(a=>a.kode===b.jenis)?.nama??b.jenis,berkas:b}));
  const aturanAktif=aturan.filter(a=>a.aktif&&(susulan?a.kode.startsWith('bukti_tambahan'):dapatAwal&&(a.kode===a1[form.kasus_a1]||/^a(?:[2-9]|1[0-6])$/.test(a.kode))));
  for(const a of aturanAktif){
    let row=baris.find(r=>r.kode===a.kode);
    if(!row){row={kode:a.kode,nama:a.nama};baris.push(row)}
    row.wajib=a.wajib||a.kode===a1[form.kasus_a1]||a.kode==='a2'&&['transfer','keduanya'].includes(form.dasar_rekognisi);
  }
  baris.sort((a,b)=>a.kode.localeCompare(b.kode,'id',{numeric:true}));
  return <section className={`v2-panel ${styles.root}`}><h2>Data dan berkas calon</h2>
    {galat && <p role="alert" className="v2-error">{galat}</p>}{pesan && <p role="status" className="v2-info">{pesan}</p>}
    {status === 'validasi_biaya_pendaftaran' && <p>Menunggu Admin memeriksa pembayaran dan berkas awal pendaftaran. Formulir RPL terbuka setelah pemeriksaan selesai.</p>}
    {['menunggu_berkas','revisi_berkas'].includes(status) && <>
      <div className={styles.biodataToolbar}><div><h3>Biodata tambahan RPL</h3><p>{!detail?'Memuat biodata…':editBiodata?'Lengkapi atau ubah biodata, lalu simpan.':'Biodata tersimpan. Pilih Edit biodata untuk mengubah isian.'}</p></div>
        {detail&&!editBiodata&&<button type="button" disabled={sibuk} onClick={()=>{setEditBiodata(true);setHasilBiodata({status:'idle',pesan:''})}}>Edit biodata</button>}
      </div>
      <fieldset className={`v2-form pendaftaran-awal ${styles.biodata}`} disabled={!detail||!editBiodata||sibuk}>
      <LabelIsian petunjuk="Pilih dasar dokumen utama sesuai riwayat pendidikan Anda.">Riwayat pendidikan <select value={form.kasus_a1} onChange={e => ubah('kasus_a1', e.target.value)}>
        <option value="">Pilih</option><option value="lulusan">Lulusan</option><option value="pindahan">Pindahan</option>
        <option value="mengundurkan_diri">Mengundurkan diri</option></select></LabelIsian>
      <LabelIsian petunjuk="Status perkawinan calon saat mendaftar.">Status perkawinan <select value={form.status_perkawinan} onChange={e => ubah('status_perkawinan', e.target.value)}>
        <option value="">Pilih</option><option value="belum_kawin">Belum kawin</option><option value="kawin">Kawin</option>
        <option value="cerai_hidup">Cerai hidup</option><option value="cerai_mati">Cerai mati</option></select></LabelIsian>
      <LabelIsian petunjuk="Pilih kewarganegaraan calon.">Kebangsaan<select value={form.kebangsaan} onChange={e=>ubah('kebangsaan',e.target.value)}><option value="WNI">WNI</option><option value="WNA">WNA</option></select></LabelIsian>
      <LabelIsian petunjuk="Jalan dan nomor rumah sesuai KTP.">Alamat KTP<input value={form.alamat_ktp} onChange={e=>ubah('alamat_ktp',e.target.value)}/></LabelIsian>
      <div className="pendaftaran-awal-lebar"><PilihanWilayah id="rpl-ktp" nilai={wilayah} ubah={(key,value)=>{setWilayah(before=>({...before,[key]:value}));setHasilBiodata({status:'idle',pesan:''})}}/></div>
      <div className="pendaftaran-sekolah pendaftaran-awal-lebar"><LabelIsian petunjuk="Ketik minimal 3 huruf; pilih kampus dari referensi atau isi manual bila tidak ditemukan.">Perguruan tinggi asal<input value={form.institusi_asal} autoComplete="off" onChange={e=>{ubah('institusi_asal',e.target.value);setKampusDipilih(false)}}/></LabelIsian>
        {!!kampus.length&&<ul className="pendaftaran-sekolah-hasil">{kampus.map(k=><li key={k.kode}><button type="button" onClick={()=>{ubah('institusi_asal',k.nama);setKampusDipilih(true);setKampus([])}}><b>{k.nama}</b><span>{k.kode} - {k.kabupaten} - {k.provinsi}</span></button></li>)}</ul>}
      </div>
      <LabelIsian petunjuk="Pilih jenjang pendidikan terakhir.">Pendidikan terakhir<select value={form.pendidikan_terakhir} onChange={e=>ubah('pendidikan_terakhir',e.target.value)}>
        <option value="">Pilih pendidikan terakhir</option>
        {form.pendidikan_terakhir&&!pendidikan.includes(form.pendidikan_terakhir)&&<option value={form.pendidikan_terakhir}>{form.pendidikan_terakhir} (data sebelumnya)</option>}
        {pendidikan.map(p=><option key={p} value={p}>{p}</option>)}
      </select></LabelIsian>
      {([['kode_pos','Kode pos'],
        ['prodi_asal','Program studi asal'],['tahun_lulus','Tahun lulus'],['instansi_pekerjaan','Instansi pekerjaan']] as [keyof Biodata,string][]).map(([key, title]) =>
        <LabelIsian key={key} petunjuk={key==='tahun_lulus'?'Ketik empat angka atau pilih tahun dari daftar.':key==='institusi_asal'?'Isi perguruan tinggi asal calon.':'Isi bila berlaku untuk riwayat RPL.'}>{title} {key==='tahun_lulus'?<PemilihTahun min={1900} value={form.tahun_lulus} onChange={v=>ubah(key,v)}/>:<input value={String(form[key] ?? '')} onChange={e => ubah(key, e.target.value)}
          type="text"/>}</LabelIsian>)}
      {(['telepon_rumah','telepon_kantor'] as const).map(key=>{
        const invalid=!!teleponDiperiksa[key]&&!!form[key].trim()&&!formatTelepon.test(form[key].trim());
        return <LabelIsian key={key} petunjuk={petunjukTelepon}>{key==='telepon_rumah'?'Telepon rumah':'Telepon kantor'}
          <input type="tel" inputMode="tel" autoComplete="tel" placeholder="+62274555123" value={form[key]}
            aria-invalid={invalid||undefined} aria-describedby={invalid?`rpl-error-${key}`:undefined}
            onBlur={()=>setTeleponDiperiksa(before=>({...before,[key]:true}))}
            onChange={e=>ubah(key,e.target.value)}/>
          {invalid&&<small id={`rpl-error-${key}`} role="alert">Nomor harus diawali + dan kode negara, berisi 8–15 digit tanpa spasi.</small>}
        </LabelIsian>;
      })}
      <LabelIsian petunjuk="Tuliskan satu pengalaman kerja pada setiap baris.">Riwayat pekerjaan
        <textarea value={form.riwayat_pekerjaan.map(String).join('\n')}
          onChange={e => {setForm(before => ({...before, riwayat_pekerjaan: e.target.value.split('\n').map(x => x.trim()).filter(Boolean)}));setHasilBiodata({status:'idle',pesan:''})}}/>
      </LabelIsian>
      </fieldset>
      <div className={styles.simpanBiodata}>
        {editBiodata&&<>
        <p>Menyimpan biodata saja. Berkas dapat diunggah dan dikirim ke Admisi setelahnya.</p>
        <div className={styles.aksiBerkas}><button type="button" disabled={sibuk} aria-describedby="rpl-hasil-simpan-biodata" onClick={() => void jalankan('rpl_simpan_biodata',
          {p_pengajuan: pengajuan, p_data: {...form, alamat_ktp:[form.alamat_ktp,wilayah.provinsi,wilayah.kabupaten,wilayah.kecamatan,wilayah.desa_kelurahan].join('\n'), tahun_lulus: form.tahun_lulus || null}}, 'Biodata tersimpan.')}>
          {hasilBiodata.status==='saving'?'Menyimpan…':'Simpan biodata dulu'}</button>
          <button type="button" disabled={sibuk} onClick={()=>{setHasilBiodata({status:'idle',pesan:''});void muat()}}>Batalkan perubahan</button></div>
        </>}
        <div id="rpl-hasil-simpan-biodata" aria-live="polite" aria-atomic="true">
          {hasilBiodata.pesan&&<p className={hasilBiodata.status==='error'?'v2-error':hasilBiodata.status==='success'?'v2-success':undefined}>{hasilBiodata.pesan}</p>}
        </div>
      </div>
    </>}
    {!!baris.length&&<section className={styles.rekap}><div className={styles.rekapHeading}><h3>Pemeriksaan berkas RPL</h3>
      <span className={styles.ringkasBerkas}>{terbaru.filter(b=>b.status==='sesuai').length}/{terbaru.length} unggahan sesuai</span></div>
      {susulan&&<p>Sebaiknya gabungkan bukti sanggahan dalam satu PDF. Jika perlu, unggah dua PDF terpisah, maksimal 6 MB per berkas.</p>}
      <RplTabelBerkas baris={baris} tindakan={({kode,nama,berkas})=>{
        const aturanItem=aturanAktif.find(a=>a.kode===kode);
        if(!aturanItem||status==='revisi_berkas'&&berkas?.status==='sesuai')return null;
        return koreksiJenis!==kode?<button type="button" disabled={sibuk} onClick={()=>{setFiles({});setKoreksiJenis(kode)}}>{berkas?'Ganti berkas':'Unggah'}</button>:
          <><label>{nama}<input type="file" accept={aturanItem.format_berkas.join(',')} disabled={sibuk} onChange={e=>setFiles(old=>({...old,[kode]:e.target.files?.[0]??null}))}/><small>Maks. 6 MB</small></label>
          <button type="button" disabled={!files[kode]||sibuk} onClick={()=>void unggah(kode)}>Simpan berkas</button>
          <button type="button" disabled={sibuk} onClick={()=>{setKoreksiJenis('');setFiles(old=>({...old,[kode]:null}))}}>Batal</button>
          <small role="status">{hasilUnggah[kode]?.pesan}</small></>;
      }}/>
      {status==='menunggu_berkas'&&<button type="button" disabled={sibuk||Object.values(files).some(Boolean)} onClick={()=>void jalankan('rpl_lanjut_tahap',{p_pengajuan:pengajuan,p_tindakan:'kirim_berkas',p_catatan:null},'Berkas dikirim untuk pemeriksaan.')}>Kirim berkas ke Admisi</button>}
      {status==='revisi_berkas'&&<div className={styles.kirimUlang}>
        <p>{terbaru.some(b=>b.status==='perbaiki')?'Ganti semua berkas yang diberi catatan sebelum mengirim ulang.':'Perbaikan tersimpan. Kirim ulang agar Admin memeriksa versi terbaru.'}</p>
        <button type="button" className="v2-primary" disabled={sibuk||terbaru.some(b=>b.status==='perbaiki')||Object.values(files).some(Boolean)}
          onClick={()=>void jalankan('rpl_lanjut_tahap',{p_pengajuan:pengajuan,p_tindakan:'kirim_berkas',p_catatan:null},'Perbaikan dikirim kembali ke Admisi.')}>Kirim ulang ke Admisi</button>
      </div>}
    </section>}
  </section>;
}
