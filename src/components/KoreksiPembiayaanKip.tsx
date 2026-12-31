'use client';
import {useToast} from './Toast';

import {useEffect,useMemo,useState,type FormEvent} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {labelMetodeSeleksi} from '@/lib/pilihan-pendaftaran';
import {useOrbitBusy} from './OrbitDot';
import {ConfirmDialog} from './ConfirmDialog';
import styles from './KoreksiPembiayaanKip.module.css';

type Calon={id:string;kode_prodi:string;konfigurasi_id:string;telepon:string;asal_sekolah:string};
type DataAwal={nisn?:string|null;npsn?:string|null;jenis_identitas?:string|null;nomor_identitas?:string|null};
type Prodi={kode:string;nama:string;jenjang:string};
type Paket={id:string;kode_prodi:string;program:string;gelombang_id:string|null};
type Tarif={kode_prodi:string;seleksi:string[]};
type Syarat={jenis:string;nama:string;wajib:boolean;format_berkas:string[]};
type Berkas={jenis:string;lokasi:string;nama:string};
type Props={calon:Calon;awal:DataAwal;prodi:Prodi[];berkasTersedia:string[];terkunciTagihan:boolean;selesai:()=>Promise<void>};

const kelompokKontak=[
 {nama:'Ibu kandung',kolomNama:'nama_ibu_kandung',telepon:'telepon_seluler_ibu',wa:'whatsapp_ibu',wajib:true},
 {nama:'Ayah',kolomNama:'nama_ayah',telepon:'telepon_seluler_ayah',wa:'whatsapp_ayah',wajib:false},
];
const maksimum=6*1024*1024;
const pesanTagihan='Tagihan sudah diproses. Rekonsiliasi Keuangan diperlukan sebelum pindah ke KIP.';

export function KoreksiPembiayaanKip({calon,awal,prodi,berkasTersedia,terkunciTagihan,selesai}:Props){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]);
 const [buka,setBuka]=useState(false),[muat,setMuat]=useState(false),[memeriksa,setMemeriksa]=useState(false);
 const [paket,setPaket]=useState<Paket[]>([]),[tarif,setTarif]=useState<Tarif[]>([]);
 const [paketId,setPaketId]=useState(''),[prodiKedua,setProdiKedua]=useState(''),[seleksi,setSeleksi]=useState('');
 const [syarat,setSyarat]=useState<Syarat[]>([]),[galatSyarat,setGalatSyarat]=useState('');
 const [isian,setIsian]=useState<Record<string,string>>({});
 const [file,setFile]=useState<Record<string,File>>({});
 const [unggah,setUnggah]=useState<Record<string,{file:File;berkas:Berkas}>>({});
 const [alasan,setAlasan]=useState(''),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 const [konfirmasi,setKonfirmasi]=useState(false),[tersimpan,setTersimpan]=useState(false);
 const [sibuk,setSibuk]=useOrbitBusy('Menyimpan perubahan ke KIP Kuliah…');
 const paketTujuan=paket.find(p=>p.id===paketId);
 const pilihanKedua=paket.filter(p=>p.kode_prodi!==paketTujuan?.kode_prodi&&p.program===paketTujuan?.program);
 const opsiSeleksi=tarif.find(t=>t.kode_prodi===paketTujuan?.kode_prodi)?.seleksi??[];
 const perluNik=!/^\d{16}$/.test(awal.nomor_identitas??'');
 const kontakCalonValid=/^\+[1-9]\d{7,14}$/.test(calon.telepon);
 const namaProdi=(kode:string)=>prodi.find(p=>p.kode===kode)?.nama??kode;
 const daftarSyarat=syarat.filter(item=>item.wajib||item.jenis==='bukti_desil');

 useEffect(()=>{
  if(!buka||terkunciTagihan)return;
  let hidup=true;
  setMuat(true);
  void Promise.all([
   db.from('paket_biaya_pmb').select('id,kode_prodi,program,gelombang_id')
    .eq('konfigurasi_id',calon.konfigurasi_id).eq('aktif',true).eq('kelompok','kip')
    .eq('jalur','non_rpl').eq('kelas','reguler').eq('cara_kuliah','tatap_muka').eq('hasil','menunggu')
    .eq('tunggu_hasil',true).eq('biaya_daftar',0).eq('ipi_saat_daftar',false),
   db.from('pengaturan_prodi').select('kode_prodi,seleksi').eq('konfigurasi_id',calon.konfigurasi_id),
   db.rpc('gelombang_aktif_pmb',{p_konfigurasi:calon.konfigurasi_id}),
  ]).then(([p,t,g])=>{
   if(!hidup)return;
   setMuat(false);
   if(p.error||t.error||g.error){setGalat('Pilihan KIP belum dapat dimuat.');return}
   const tersedia=(p.data??[]).filter(item=>g.data&&(!item.gelombang_id||item.gelombang_id===g.data));
   const asal=tersedia.find(item=>item.kode_prodi===calon.kode_prodi);
   setPaket(tersedia);setTarif(t.data??[]);
   if(asal){setPaketId(asal.id);setSeleksi(t.data?.find(item=>item.kode_prodi===asal.kode_prodi)?.seleksi?.[0]??'')}
   if(tersedia.length<2)setGalat('Belum ada dua program studi KIP yang tersedia pada gelombang ini.');
  }).catch(()=>{if(hidup){setGalat('Pilihan KIP belum dapat dimuat.');setMuat(false)}});
  return()=>{hidup=false};
 },[buka,calon.kode_prodi,calon.konfigurasi_id,db,terkunciTagihan]);

 useEffect(()=>{
  if(!buka||!paketTujuan||!seleksi)return;
  let hidup=true;
  setMemeriksa(true);setGalatSyarat('');setSyarat([]);
  void Promise.resolve(db.rpc('persyaratan_untuk_pilihan_klaim',{
   p_konfigurasi:calon.konfigurasi_id,p_prodi:paketTujuan.kode_prodi,p_paket:paketTujuan.id,
   p_seleksi:seleksi,p_klaim_s2:null,
  })).then(({data,error})=>{
   if(!hidup)return;
   setMemeriksa(false);
   if(error){setGalatSyarat('Persyaratan berkas KIP belum dapat dimuat.');return}
   setSyarat((data??[]) as Syarat[]);
  }).catch(()=>{if(hidup){setMemeriksa(false);setGalatSyarat('Persyaratan berkas KIP belum dapat dimuat.')}});
  return()=>{hidup=false};
 },[buka,calon.konfigurasi_id,db,paketTujuan,seleksi]);

 function mulai(){
  setBuka(true);setGalat('');setPaketId('');setProdiKedua('');setSeleksi('');
  setSyarat([]);setFile({});setUnggah({});setAlasan('');
  setIsian({nisn:awal.nisn??'',npsn:awal.npsn??''});
 }
 function ubah(kolom:string,nilai:string){setIsian(sebelum=>({...sebelum,[kolom]:nilai}))}
 function pilihPaket(id:string){
  const tujuan=paket.find(p=>p.id===id);
  setPaketId(id);setProdiKedua('');setFile({});setUnggah({});
  setSeleksi(tarif.find(t=>t.kode_prodi===tujuan?.kode_prodi)?.seleksi[0]??'');
 }
 function periksa(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setGalat('');
  if(terkunciTagihan){setGalat(pesanTagihan);return}
  if(
   !paketTujuan||!pilihanKedua.some(p=>p.kode_prodi===prodiKedua)||!opsiSeleksi.includes(seleksi)
  ){setGalat('Pilih prodi pertama, prodi kedua yang berbeda, dan dasar seleksi.');return}
  if(!/^\d{10}$/.test(isian.nisn??'')||!/^\d{8}$/.test(isian.npsn??'')||!/^\d{16}$/.test(isian.nomor_kk??'')||
   perluNik&&!/^\d{16}$/.test(isian.nomor_identitas??'')||!['L','P'].includes(isian.jenis_kelamin)||!/^[1-6]$/.test(isian.desil??'')){
   setGalat('Periksa NISN, NPSN, NIK, nomor KK, jenis kelamin, dan Desil.');return;
  }
  if((isian.nama_ibu_kandung?.trim().length??0)<3||!isian.rt?.trim()||!isian.rw?.trim()||!isian.dusun?.trim()){
   setGalat('Isi nama ibu kandung serta RT, RW, dan dusun.');return;
  }
  if(!kelompokKontak.some(k=>[isian[k.telepon],isian[k.wa]].some(n=>(n?.trim().length??0)>=8))){
   setGalat('Isi minimal satu nomor kontak aktif ayah atau ibu.');return;
  }
  const raporValid=(nilai:string)=>/^\d{1,3}(?:\.\d{1,2})?$/.test(nilai)&&Number(nilai)<=100;
  if(!raporValid(isian.nilai_rapor_4??'')||!raporValid(isian.nilai_rapor_5??'')||
   isian.nilai_rapor_6&&!raporValid(isian.nilai_rapor_6)){
   setGalat('Periksa nilai rapor semester 4, 5, dan 6. Gunakan angka 0 sampai 100.');return;
  }
  for(const item of daftarSyarat){
   const berkas=file[item.jenis];
   if(!berkas&&!berkasTersedia.includes(item.jenis)){setGalat('Unggah '+item.nama+'.');return}
   if(berkas&&(!item.format_berkas.includes(berkas.type)||berkas.size<1||berkas.size>maksimum)){
    setGalat('Periksa format dan ukuran '+item.nama+'. Maksimal 6 MB.');return;
   }
  }
  if(!daftarSyarat.some(item=>item.jenis==='bukti_desil')){setGalat('Aturan bukti Desil KIP belum tersedia.');return}
  if(alasan.trim().length<10){setGalat('Isi alasan perubahan minimal 10 karakter.');return}
  setKonfirmasi(true);
 }

 async function simpan(){
  setSibuk(true);setGalat('');setPesan('');
  try{
   const {data:{session}}=await db.auth.getSession();
   if(!session)throw Error('Sesi berakhir. Silakan masuk kembali.');
   const panggil=async (isi:Record<string,unknown>)=>{
    const response=await fetch('/api/admin/koreksi-kip',{
     method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
     body:JSON.stringify({pendaftaran_id:calon.id,paket_id:paketId,dasar_seleksi:seleksi,...isi}),
    });
    const hasil=await response.json();
    if(!response.ok)throw Error(hasil.pesan??'Koreksi belum dapat diproses.');
    return hasil;
   };
   const berkas:Berkas[]=[];
   for(const item of daftarSyarat){
    const lampiran=file[item.jenis];
    if(!lampiran||berkasTersedia.includes(item.jenis))continue;
    if(unggah[item.jenis]?.file===lampiran){berkas.push(unggah[item.jenis].berkas);continue}
    const {lokasi,token}=await panggil({tindakan:'unggah',jenis:item.jenis,mime:lampiran.type,ukuran:lampiran.size});
    const {error}=await db.storage.from('berkas-pmb').uploadToSignedUrl(lokasi,token,lampiran,{contentType:lampiran.type});
    if(error)throw Error('Gagal mengunggah '+item.nama+'.');
    const data={jenis:item.jenis,lokasi,nama:lampiran.name.slice(0,180)};
    berkas.push(data);
    setUnggah(sebelum=>({...sebelum,[item.jenis]:{file:lampiran,berkas:data}}));
   }
   await panggil({tindakan:'simpan',isian:{...isian,kode_prodi_2:prodiKedua},alasan,berkas});
   setTersimpan(true);setBuka(false);
   toast('sukses','Perubahan ke KIP Kuliah tersimpan.');
   setPesan('Pembiayaan diubah ke KIP Kuliah. Status menunggu seleksi KIP.');
   await selesai();
  }catch(e){setGalat(e instanceof Error?e.message:'Perubahan pembiayaan belum dapat disimpan.')}
  finally{setSibuk(false);setKonfirmasi(false)}
 }

 function input(key:string,label:string,{max=150,numerik=false,tipe='text',wajib=false}={}){
  return <label>{label}{wajib&&<span className="signup-wajib" aria-hidden="true"> *</span>}
   <input type={tipe} maxLength={max} inputMode={numerik?'numeric':undefined} required={wajib}
    value={isian[key]??''} onChange={e=>ubah(key,numerik?e.target.value.replace(/\D/g,'').slice(0,max):e.target.value)}/>
  </label>;
 }
 if(awal.jenis_identitas&&awal.jenis_identitas!=='nik')return null;
 return <section className="v2-verifikasi">
  <h3>Koreksi pembiayaan</h3>
  {tersimpan?<p className="v2-success" role="status">{pesan}</p>:<>
   <p>Alihkan pendaftaran Mandiri kelas pagi ke pengajuan KIP Kuliah sebelum keputusan penerimaan.</p>
   {terkunciTagihan?<p className="v2-note">{pesanTagihan}</p>:!kontakCalonValid?
    <p className="v2-note">Perbaiki nomor calon ke format internasional melalui Koreksi Data.</p>:
    !buka?<button type="button" onClick={mulai}>Alihkan ke KIP Kuliah</button>:
    <form noValidate onSubmit={periksa}>
     {muat?<p role="status">Memuat pilihan KIP…</p>:<fieldset className={styles.form} disabled={sibuk}>
      <legend>Prodi dan identitas KIP</legend>
      <label>Prodi pilihan 1 <span className="signup-wajib" aria-hidden="true">*</span>
       <select value={paketId} onChange={e=>pilihPaket(e.target.value)}><option value="">Pilih prodi</option>
        {paket.map(p=><option key={p.id} value={p.id}>{namaProdi(p.kode_prodi)}</option>)}</select>
      </label>
      <label>Prodi pilihan 2 <span className="signup-wajib" aria-hidden="true">*</span>
       <select value={prodiKedua} disabled={!paketTujuan} onChange={e=>setProdiKedua(e.target.value)}><option value="">Pilih prodi kedua</option>
        {[...new Set(pilihanKedua.map(p=>p.kode_prodi))].map(k=><option key={k} value={k}>{namaProdi(k)}</option>)}</select>
      </label>
      <label>Dasar seleksi <span className="signup-wajib" aria-hidden="true">*</span>
       <select value={seleksi} onChange={e=>{setSeleksi(e.target.value);setFile({});setUnggah({})}}>
        <option value="">Pilih dasar seleksi</option>{opsiSeleksi.map(v=><option key={v} value={v}>{labelMetodeSeleksi[v]??v}</option>)}
       </select>
      </label>
      <label>Desil DTSEN <span className="signup-wajib" aria-hidden="true">*</span>
       <select value={isian.desil??''} onChange={e=>ubah('desil',e.target.value)}><option value="">Sesuai bukti Desil</option>
        {[1,2,3,4,5,6].map(v=><option key={v} value={v}>Desil {v}{v>4?' · perlu verifikasi Admisi':''}</option>)}</select>
      </label>
      {input('nisn','NISN',{max:10,numerik:true,wajib:true})}
      {input('npsn','NPSN asal sekolah',{max:8,numerik:true,wajib:true})}
      {perluNik&&input('nomor_identitas','NIK',{max:16,numerik:true,wajib:true})}
      {input('nomor_kk','Nomor Kartu Keluarga',{max:16,numerik:true,wajib:true})}
      <label>Jenis kelamin <span className="signup-wajib" aria-hidden="true">*</span>
       <select value={isian.jenis_kelamin??''} onChange={e=>ubah('jenis_kelamin',e.target.value)}><option value="">Pilih jenis kelamin</option>
        <option value="L">Laki-laki</option><option value="P">Perempuan</option></select>
      </label>
      <label>Nomor calon<input value={calon.telepon} readOnly/></label>
     </fieldset>}
     {!muat&&paket.length>0&&<>
      <fieldset className={styles.form} disabled={sibuk}>
       <legend>Alamat dan kontak orang tua</legend>
       {input('rt','RT',{max:5,wajib:true})}{input('rw','RW',{max:5,wajib:true})}
       {input('dusun','Dusun atau lingkungan',{max:100,wajib:true})}
       <p className={styles.lebar}>Isi minimal satu nomor telepon atau WhatsApp ayah atau ibu.</p>
       {kelompokKontak.map(k=><div className={styles.grup} key={k.nama}>
        <strong className={styles.lebar}>{k.nama}</strong>
        {input(k.kolomNama,'Nama '+k.nama.toLowerCase(),{wajib:k.wajib})}
        {input(k.telepon,'Telepon '+k.nama.toLowerCase(),{tipe:'tel',max:30})}
        {input(k.wa,'WhatsApp '+k.nama.toLowerCase(),{tipe:'tel',max:30})}
       </div>)}
      </fieldset>
      <fieldset className={styles.form} disabled={sibuk}>
       <legend>Nilai rapor dan prestasi</legend>
       {[4,5,6].map(semester=><label key={semester}>Rata-rata rapor semester {semester}{semester!==6&&<span className="signup-wajib" aria-hidden="true"> *</span>}
        <input type="number" min="0" max="100" step=".01" required={semester!==6}
         value={isian['nilai_rapor_'+semester]??''} onChange={e=>ubah('nilai_rapor_'+semester,e.target.value)}/>
       </label>)}
       <label className={styles.lebar}>Prestasi khusus<textarea rows={2} value={isian.prestasi_khusus??''}
        maxLength={1000} onChange={e=>ubah('prestasi_khusus',e.target.value)}/></label>
      </fieldset>
      <fieldset className={styles.form} disabled={sibuk}>
       <legend>Berkas wajib KIP</legend>
       {memeriksa?<p role="status">Memeriksa persyaratan tujuan…</p>:galatSyarat?<p className="v2-error" role="alert">{galatSyarat}</p>:
        daftarSyarat.length===0?<p>Pilih prodi dan dasar seleksi untuk memuat persyaratan.</p>:
        daftarSyarat.map(item=><div key={item.jenis}>
         {berkasTersedia.includes(item.jenis)?<p><strong>{item.nama}</strong> · Sudah tersimpan</p>:
          <label>{item.nama} <span className="signup-wajib" aria-hidden="true">*</span>
           <input type="file" accept={item.format_berkas.join(',')} required onChange={e=>{
            const pilihan=e.target.files?.[0];
            setFile(sebelum=>{
             const berikut={...sebelum};if(pilihan)berikut[item.jenis]=pilihan;else delete berikut[item.jenis];return berikut;
            });
           }}/><small>Maksimal 6 MB.</small>
          </label>}
        </div>)}
      </fieldset>
      <label>Alasan perubahan <span className="signup-wajib" aria-hidden="true">*</span>
       <textarea required minLength={10} rows={3} maxLength={1000} value={alasan} disabled={sibuk}
        onChange={e=>setAlasan(e.target.value)}/></label>
      <p className="v2-note">Tagihan daftar yang belum diproses disesuaikan ke Rp0. Calon masuk status Menunggu seleksi KIP.</p>
     </>}
     <div className="v2-toolbar">
      <button type="submit" className="v2-primary" disabled={muat||sibuk||memeriksa||!!galatSyarat||!paketTujuan}>Tinjau perubahan</button>
      <button type="button" disabled={sibuk} onClick={()=>{setBuka(false);setGalat('')}}>Batal</button>
     </div>
    </form>}
  </>}
  {galat&&<p className="v2-error" role="alert">{galat}</p>}
  <ConfirmDialog open={konfirmasi} title="Alihkan pembiayaan ke KIP Kuliah?"
   description={paketTujuan?namaProdi(paketTujuan.kode_prodi)+' dan '+namaProdi(prodiKedua)+'. Hasil pengajuan menunggu seleksi KIP.':'Periksa kembali pilihan KIP.'}
   confirmLabel="Ya, simpan pengajuan KIP" busy={sibuk} onCancel={()=>setKonfirmasi(false)} onConfirm={()=>void simpan()}/>
 </section>;
}
