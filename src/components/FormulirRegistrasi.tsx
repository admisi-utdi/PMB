'use client';
import {useOrbitBusy} from '@/components/OrbitDot';
import {kabarkanPerkembanganCalon} from '@/lib/perkembangan-calon';
import {useEffect,useMemo,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {createPmbClient} from '@/lib/supabase';
import {useAkunPortal} from './PortalShell';
import {SuratPenerimaanButton} from './SuratPenerimaanButton';
import {PilihanWilayah} from './PilihanWilayah';
import {InputRupiah} from './InputRupiah';
import {BerkasTahap3Calon} from './BerkasTahap3';
import {bacaBerkasTahap3,hapusUnggahanCalon,unggahBerkasCalon,type BerkasTahap3,type UnggahanCalon} from '@/lib/berkas-calon';

type Pendaftaran={id:string;nomor:string;nama:string;asal_sekolah:string;kode_prodi:string;status:string};
type KontakKip={nisn?:string;nama_ayah:string;nama_ibu_kandung:string;telepon_seluler_ayah:string;whatsapp_ayah:string;telepon_seluler_ibu:string;whatsapp_ibu:string};
const formatInternasional=/^\+[1-9][0-9]{7,14}$/;
const petunjukTelepon='Gunakan format internasional, misalnya +628123456789. Jangan awali dengan 08.';
type Kolom={key:string;label:string;type?:string;hint?:string};
const orangTua:Kolom[]=[
 {key:'nama',label:'Nama lengkap',hint:'Isi sesuai dokumen keluarga.'},
 {key:'telepon',label:'Nomor telepon/WhatsApp',type:'tel',hint:'Contoh +628123456789. Kosongkan jika tidak ada nomor.'},
 {key:'pekerjaan',label:'Pekerjaan',hint:'Contoh wiraswasta atau tidak bekerja.'},
 {key:'penghasilan',label:'Penghasilan per bulan (Rp)',hint:'Ketik 1000000 → 1.000.000. Titik ribuan otomatis; isi 0 jika tidak berpenghasilan.'},
 {key:'alamat',label:'Alamat jalan dan nomor rumah',hint:'Isi jalan, nomor rumah, atau dusun.'},
];
const pendidikan:Kolom[]=[
 {key:'jenis_pendidikan',label:'Jenjang pendidikan terakhir',hint:'Contoh SMA, SMK, D3, atau S1.'},
 {key:'nama_institusi',label:'Nama SMA/SMK/MA atau perguruan tinggi',hint:'Isi nama resmi sekolah atau kampus.'},
 {key:'jurusan_atau_prodi',label:'Jurusan atau program studi',hint:'Isi sesuai ijazah. Tulis Tidak ada jika tanpa jurusan.'},
 {key:'nomor_ijazah',label:'Nomor ijazah terakhir',hint:'Jika ijazah belum terbit, bagian ini dapat dilengkapi kemudian.'},
 {key:'tahun_lulus',label:'Tahun lulus',type:'number',hint:'Isi empat angka. Kosongkan jika belum lulus.'},
];

export function FormulirRegistrasi(){
 const db=useMemo(()=>createPmbClient(),[]),akun=useAkunPortal();
 const [daftar,setDaftar]=useState<Pendaftaran[]>([]),[pilih,setPilih]=useState(''),[form,setForm]=useState<Record<string,string>>({});
 const [kontakKip,setKontakKip]=useState<KontakKip|null>(null);
 const [muat,setMuat]=useState(true),[bolehIsi,setBolehIsi]=useState(false),[nimTerbit,setNimTerbit]=useState(false),[nimAktif,setNimAktif]=useState(false),[sibuk,setSibuk]=useOrbitBusy('Menyimpan data registrasi…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 const [nisnSibuk,setNisnSibuk]=useState(false),[nisnAsli,setNisnAsli]=useState('');
 const [belumTersimpan,setBelumTersimpan]=useState(false);
 const [teleponDiperiksa,setTeleponDiperiksa]=useState<Record<string,boolean>>({});
 const [tersimpan,setTersimpan]=useState(false),[ubahMode,setUbahMode]=useState(true);
 const [emailAktivasi,setEmailAktivasi]=useState('');
 const [nisnWajib,setNisnWajib]=useState(false);
 const [s1,setS1]=useState(false),[lengkapTersimpan,setLengkapTersimpan]=useState(false);
 const [berkas,setBerkas]=useState<BerkasTahap3[]>([]);
 const [pdfTersedia,setPdfTersedia]=useState(false);
 const [registrasiBelumLunas,setRegistrasiBelumLunas]=useState(false);
 const [fileBaru,setFileBaru]=useState<Record<string,File|undefined>>({});
 const keduaWafat=form.ayah_meninggal==='true'&&form.ibu_meninggal==='true';
 const dataLengkap=(!nisnWajib||/^[0-9]{10}$/.test(form.nisn??'')&&!nisnSibuk)&&(s1?['nama_ayah','nama_ibu']:['nama_ayah','nama_ibu','jenis_pendidikan','nama_institusi','jurusan_atau_prodi']).every(key=>(form[key]?.trim().length??0)>=2)&&/^(?:[0-9]|[12][0-9]|30)$/.test(form.jumlah_saudara_kandung??'');
 const bolehAktivasi=tersimpan&&!ubahMode&&!belumTersimpan&&dataLengkap&&(!s1||lengkapTersimpan);
 const terpilih=daftar.find(p=>p.id===pilih);
 useEffect(()=>{if(!akun?.id)return;let hidup=true;void db.from('pendaftaran').select('id,nomor,nama,asal_sekolah,kode_prodi,status').eq('pengguna_id',akun.id).order('dikirim_pada',{ascending:false}).then(({data,error})=>{if(!hidup)return;if(error)setGalat(error.message);else{const rows=(data??[]) as Pendaftaran[];setDaftar(rows);setPilih(rows.find(p=>p.status==='diterima')?.id??'')}setMuat(false)});return()=>{hidup=false}},[akun?.id,db]);
 useEffect(()=>{
  if(!pilih)return;
  let hidup=true;
  setMuat(true);setBolehIsi(false);setGalat('');setPesan('');
  void Promise.all([
   db.from('registrasi_lanjutan').select('*').eq('pendaftaran_id',pilih).maybeSingle(),
   db.from('tagihan').select('nominal,status,pembayar').eq('pendaftaran_id',pilih).eq('jenis','kuliah_pertama'),
   db.from('data_kip_pendaftaran').select('nisn,nama_ayah,nama_ibu_kandung,telepon_seluler_ayah,whatsapp_ayah,telepon_seluler_ibu,whatsapp_ibu').eq('pendaftaran_id',pilih).maybeSingle(),
   db.from('data_awal_pendaftaran').select('jalur_masuk,jenis_sekolah,jurusan_sekolah,nisn,nisn_pengganti').eq('pendaftaran_id',pilih).maybeSingle(),
   db.rpc('status_nim_pmb',{p_pendaftaran:pilih}),
   db.rpc('berkas_tahap3_pmb',{p_id:pilih}),
   db.from('program_studi').select('jenjang').eq('kode',daftar.find(p=>p.id===pilih)?.kode_prodi??'').maybeSingle()
  ]).then(([registrasi,tagihan,kip,awal,nimStatus,dokumen,prodi])=>{
   if(!hidup)return;
   const error=registrasi.error??tagihan.error??kip.error??awal.error??nimStatus.error??dokumen.error??prodi.error;
   if(error){setGalat(error.message);setMuat(false);return}
   const khusus=awal.data?.jalur_masuk==='non_rpl'&&prodi.data?.jenjang==='S1';
   const aktif=!!nimStatus.data?.[0]?.aktif;
   const lengkap=!!registrasi.data?.kelengkapan_s1_pada;
   const initial=Object.fromEntries(Object.entries(registrasi.data??{}).map(([key,value])=>[key,value==null?'':String(value)]));
   const k=kip.data as KontakKip|null;
   const kontak=(...nomor:(string|undefined)[])=>nomor.find(n=>n&&formatInternasional.test(n))??nomor.find(Boolean)??'';
   setS1(khusus);setNisnWajib(prodi.data?.jenjang==='S1');
   setBerkas(dokumen.data??[]);
   setFileBaru({});setTeleponDiperiksa({});setKontakKip(k);
   setBelumTersimpan(false);setLengkapTersimpan(lengkap);setTersimpan(!!registrasi.data);
   setUbahMode(!registrasi.data||khusus&&!aktif&&!lengkap);setEmailAktivasi('');
   if(aktif)void db.from('penerbitan_nim_pmb').select('email_aktivasi_status').eq('pendaftaran_id',pilih).eq('status_nim','berlaku').maybeSingle().then(({data})=>{if(hidup)setEmailAktivasi(data?.email_aktivasi_status??'')});
   const nisnAwal=awal.data?.nisn||k?.nisn||'';
   setNisnAsli(awal.data?.nisn_pengganti?'':nisnAwal);
   setForm({...initial,nisn:nisnAwal,nisn_pengganti:String(!!awal.data?.nisn_pengganti),
    nama_ayah:initial.nama_ayah||k?.nama_ayah||'',
    nama_ibu:initial.nama_ibu||k?.nama_ibu_kandung||'',
    telepon_ayah:registrasi.data?(initial.telepon_ayah??''):kontak(k?.whatsapp_ayah,k?.telepon_seluler_ayah),
    telepon_ibu:registrasi.data?(initial.telepon_ibu??''):kontak(k?.whatsapp_ibu,k?.telepon_seluler_ibu),
    jenis_pendidikan:(khusus?awal.data?.jenis_sekolah:initial.jenis_pendidikan)||initial.jenis_pendidikan||'',
    nama_institusi:(khusus?daftar.find(p=>p.id===pilih)?.asal_sekolah:initial.nama_institusi)||initial.nama_institusi||daftar.find(p=>p.id===pilih)?.asal_sekolah||'',
    jurusan_atau_prodi:(khusus?awal.data?.jurusan_sekolah:initial.jurusan_atau_prodi)||initial.jurusan_atau_prodi||awal.data?.jurusan_sekolah||''
   });
   const adaPdf=!!nimStatus.data?.[0]?.ada_pdf;
   const belumLunas=(tagihan.data??[]).some(t=>t.pembayar==='calon'&&t.nominal>0&&t.status!=='lunas');
   setNimTerbit(!!nimStatus.data?.[0]?.terbit);setNimAktif(aktif);setPdfTersedia(adaPdf);
   setRegistrasiBelumLunas(belumLunas);setBolehIsi(adaPdf&&!belumLunas);
   setMuat(false);
  });
  return()=>{hidup=false};
 },[db,pilih,daftar]);
 function ubah(key:string,value:string){setBelumTersimpan(true);setForm(before=>({...before,[key]:value}));setPesan('')}
 async function pilihTanpaNisn(checked:boolean){
  setGalat('');setPesan('');setBelumTersimpan(true);
  if(!checked){setForm(before=>({...before,nisn_pengganti:'false',nisn:nisnAsli}));return}
  const cadangan=form.nisn_pengganti==='true'?nisnAsli:form.nisn??'';setNisnAsli(cadangan);
  setForm(before=>({...before,nisn_pengganti:'true',nisn:''}));setNisnSibuk(true);
  try{const {data,error}=await db.rpc('alokasikan_nisn_pengganti_pmb',{p_pendaftaran:pilih});if(error)throw Error(error.message);setForm(before=>({...before,nisn:String(data),nisn_pengganti:'true'}))}
  catch(e){setForm(before=>({...before,nisn:cadangan,nisn_pengganti:'false'}));setGalat(e instanceof Error?e.message:'Kode pengganti belum tersedia. Coba lagi.')}
  finally{setNisnSibuk(false)}
 }
 function alamatOrangTua(suffix:'ayah'|'ibu'){return <PilihanWilayah id={`alamat-${suffix}`} nilai={{provinsi:form[`provinsi_${suffix}`]??'',kabupaten:form[`kabupaten_${suffix}`]??'',kecamatan:form[`kecamatan_${suffix}`]??'',desa_kelurahan:form[`desa_kelurahan_${suffix}`]??''}} ubah={(t,nama)=>ubah(`${t}_${suffix}`,nama)}/>}
 function field(k:Kolom,suffix=''){
  const key=suffix?`${k.key}_${suffix}`:k.key;
  const nomor=k.type==='tel';
  const nilai=form[key]??'';
  const galatNomor=nomor&&teleponDiperiksa[key]&&!!nilai.trim()&&!formatInternasional.test(nilai.trim());
  const wajib=['nama_ayah','nama_ibu','jenis_pendidikan','nama_institusi','jurusan_atau_prodi','nama_wali','telepon_wali'].includes(key);
  return <label key={key}>{k.label}{wajib&&<span className="signup-wajib" aria-hidden="true"> *</span>}
   {k.key==='penghasilan'?<InputRupiah label={k.label} nilai={nilai===''?null:Number(nilai)} kosong ubah={n=>ubah(key,n===null?'':String(n))}/>:<input type={k.type??'text'} min={key==='tahun_lulus'?'1950':k.type==='number'?'0':undefined}
    required={wajib} minLength={wajib?2:undefined}
    max={key==='tahun_lulus'?String(new Date().getFullYear()):undefined}
    inputMode={nomor?'tel':k.type==='number'?'numeric':undefined}
    value={nilai} onChange={e=>ubah(key,e.target.value)}
    onBlur={nomor?()=>setTeleponDiperiksa(sebelum=>({...sebelum,[key]:true})):undefined}
    aria-invalid={galatNomor||undefined} aria-describedby={galatNomor?`galat-${key}`:undefined}/>}
   {k.hint&&<small>{k.hint}</small>}
   {galatNomor&&<small className="registrasi-galat-telepon" id={`galat-${key}`} role="alert">{petunjukTelepon}</small>}
  </label>;
 }
 async function simpan(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!terpilih||!ubahMode||sibuk)return;
  if(nisnWajib&&(nisnSibuk||!/^[0-9]{10}$/.test(form.nisn??''))){setGalat('Isi NISN 10 angka atau centang Tidak punya NISN.');return}
  if(!dataLengkap){setGalat(s1?'Lengkapi nama ayah, nama ibu, dan jumlah saudara kandung.':'Lengkapi nama orang tua, jumlah saudara, dan riwayat pendidikan.');return}
  if(s1){
   if(keduaWafat&&((form.nama_wali?.trim().length??0)<2||!formatInternasional.test(form.telepon_wali?.trim()??''))){
    setTeleponDiperiksa(sebelum=>({...sebelum,telepon_wali:true}));
    setGalat('Isi nama wali dan nomor telepon/WhatsApp wali dengan format internasional.');return;
   }
   if(!keduaWafat&&!(['ayah','ibu'] as const).some(suffix=>form[suffix+'_meninggal']!=='true'&&form['telepon_'+suffix]?.trim())){
    setGalat('Isi minimal satu nomor telepon/WhatsApp orang tua yang masih hidup.');return;
   }
  }
  for(const item of berkas){
   const file=fileBaru[item.jenis];
   if(item.wajib&&!item.berkas_id&&!file){setGalat('Unggah '+item.nama+'.');return}
   if(file&&(!item.format_berkas.includes(file.type)||file.size<1||file.size>6291456)){
    setGalat('Format '+item.nama+' tidak sesuai atau ukuran melebihi 6 MB.');return;
   }
  }
  const salah=(['ayah','ibu'] as const).filter(suffix=>{
   const nomor=form[`telepon_${suffix}`]?.trim();
   return form[`${suffix}_meninggal`]!=='true'&&!!nomor&&!formatInternasional.test(nomor);
  });
  if(salah.length){
   setTeleponDiperiksa({telepon_ayah:true,telepon_ibu:true});
   setGalat(petunjukTelepon);
   return;
  }
  const unggahan:UnggahanCalon[]=[];
  let sudahSimpan=false;
  setSibuk(true);setGalat('');setPesan('');
  try{
   const data=Object.fromEntries(Object.entries(form)
    .filter(([key])=>key!=='pendaftaran_id'&&key!=='diperbarui_pada'&&(nisnWajib||!['nisn','nisn_pengganti'].includes(key)))
    .map(([key,value])=>[key,value.trim()]));
   for(const suffix of ['ayah','ibu']){
    if(data[suffix+'_meninggal']==='true'){
     for(const key of ['telepon','pekerjaan','penghasilan','alamat','provinsi','kabupaten','kecamatan','desa_kelurahan'])delete data[key+'_'+suffix];
    }
   }
   for(const item of berkas){
    const file=fileBaru[item.jenis];
    if(file&&!item.berkas_id)unggahan.push(await unggahBerkasCalon(db,file,item.jenis,terpilih.id));
   }
   const hasil=await db.rpc('simpan_registrasi_lanjutan',{p_pendaftaran:terpilih.id,p_data:{...data,berkas_registrasi:unggahan}});
   if(hasil.error)throw Error(hasil.error.message);
   sudahSimpan=true;
   setFileBaru({});setLengkapTersimpan(true);
   if(unggahan.length){
    try{setBerkas(await bacaBerkasTahap3(db,terpilih.id))}
    catch{setGalat('Data tersimpan. Muat ulang untuk melihat status berkas terbaru.')}
   }
   setBelumTersimpan(false);setTersimpan(true);setUbahMode(false);
   setPesan('Data registrasi tersimpan.');
   if(!nimAktif){
    try{await prosesAktivasi(terpilih.id)}
    catch(e){setGalat(e instanceof Error?e.message:'Aktivasi belum dapat diproses.')}
   }
  }catch(e){
   if(!sudahSimpan&&unggahan.length)await hapusUnggahanCalon(db,unggahan).catch(()=>{});
   setGalat(e instanceof Error?e.message:'Data belum tersimpan.');
  }
  finally{setSibuk(false)}
 }
 async function prosesAktivasi(id:string){
  const {data:{session}}=await db.auth.getSession();
  if(!session)throw Error('Silakan masuk kembali.');
  const res=await fetch('/api/nim/aktivasi',{method:'POST',headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({pendaftaran_id:id})});
  const hasil=await res.json();
  if(!res.ok||!hasil.aktif)throw Error(hasil.pesan??'NIM belum dapat diaktivasi.');
  setNimAktif(true);setEmailAktivasi(hasil.email);
  kabarkanPerkembanganCalon();
 }
 async function aktivasi(){
  if(!terpilih||sibuk||!nimAktif&&!bolehAktivasi)return;
  setSibuk(true);setGalat('');
  try{await prosesAktivasi(terpilih.id)}
  catch(e){setGalat(e instanceof Error?e.message:'Aktivasi belum dapat diproses.')}
  finally{setSibuk(false)}
 }
 return <main className="v2-main"><h1>Data registrasi · Tahap 3</h1><section className="v2-panel registrasi-lanjutan"><p>Setelah pembayaran dikonfirmasi dan petugas menerbitkan NIM, {s1?'lengkapi data keluarga.':'lengkapi data keluarga dan pendidikan.'} Unggah berkas yang diwajibkan untuk pendaftaran Anda. NIM aktif otomatis setelah data wajib berhasil disimpan.</p>{galat&&<p className="v2-error" role="alert">{galat}</p>}{pesan&&<p className="v2-success" role="status">{pesan}</p>}{muat?<p>Memuat data…</p>:!terpilih?<p>Formulir Tahap 3 tersedia setelah pendaftaran dinyatakan diterima. <Link href="/calon/status">Lihat status pendaftaran</Link>.</p>:<>{daftar.filter(p=>p.status==='diterima').length>1&&<label>Pendaftaran<select value={pilih} disabled={sibuk||nisnSibuk} onChange={e=>setPilih(e.target.value)}>{daftar.filter(p=>p.status==='diterima').map(p=><option key={p.id} value={p.id}>{p.nomor} · {p.nama}</option>)}</select></label>}<p><b>{terpilih.nomor}</b> · {terpilih.nama}</p>{kontakKip&&<div className="v2-note"><strong>Kontak KIP dari Tahap 2</strong><p>Ibu: seluler {kontakKip.telepon_seluler_ibu||'—'} · WhatsApp {kontakKip.whatsapp_ibu||'—'}</p><p>Ayah: seluler {kontakKip.telepon_seluler_ayah||'—'} · WhatsApp {kontakKip.whatsapp_ayah||'—'}</p><small>Nama dan kontak utama telah disalin ke isian registrasi di bawah. Periksa kembali sebelum menyimpan.</small></div>}{!bolehIsi?<p className="v2-note">{registrasiBelumLunas?<>Data registrasi dibuka setelah tagihan kuliah pertama dikonfirmasi lunas oleh Keuangan. <Link href="/calon/tagihan">Periksa tagihan</Link>.</>:nimTerbit?'Bukti NIM sedang disiapkan petugas.':'Data registrasi dibuka setelah petugas menerbitkan NIM.'}</p>:<><div className="registrasi-actions">{!ubahMode&&<button type="button" disabled={sibuk} onClick={()=>{setUbahMode(true);setGalat('');setPesan('')}}>Ubah</button>}<Link href="/calon/pendaftaran">Lihat Pendaftaran saya</Link></div><form noValidate={s1} onSubmit={e=>void simpan(e)}><fieldset className={ubahMode?"registrasi-isian":"registrasi-isian is-locked"} disabled={!ubahMode||sibuk} aria-label="Isian registrasi"><p className="v2-note">Untuk alamat orang tua, pilih provinsi dahulu, lalu kabupaten/kota, kecamatan, dan desa/kelurahan. Pilihan berikutnya mengikuti wilayah yang dipilih.</p>{s1&&<p><span className="signup-wajib">*</span> wajib diisi. {keduaWafat?'Isi nama dan satu nomor telepon atau WhatsApp wali.':'Isi minimal satu nomor telepon atau WhatsApp orang tua yang masih hidup.'}</p>}{nisnWajib&&<fieldset><legend>NISN calon</legend><p>Cari NISN melalui <a href="https://nisn.data.kemendikdasmen.go.id/" target="_blank" rel="noopener noreferrer">situs resmi Kemendikdasmen ↗</a>.</p><label className="registrasi-orang-tua-status"><input type="checkbox" checked={form.nisn_pengganti==='true'} disabled={nisnSibuk} onChange={e=>void pilihTanpaNisn(e.target.checked)}/> Tidak punya NISN</label><label>{form.nisn_pengganti==='true'?'Kode pengganti NISN':'NISN'} <span className="signup-wajib" aria-hidden="true">*</span><input required inputMode="numeric" pattern="[0-9]{10}" minLength={10} maxLength={10} value={form.nisn??''} readOnly={form.nisn_pengganti==='true'} aria-describedby="petunjuk-nisn-tahap3" onChange={e=>ubah('nisn',e.target.value.replace(/\D/g,'').slice(0,10))}/><small id="petunjuk-nisn-tahap3">{nisnSibuk?'Menyiapkan kode pengganti…':form.nisn_pengganti==='true'?'Kode internal PMB diberikan otomatis oleh sistem; bukan NISN resmi kementerian.':'Nomor Induk Siswa Nasional, 10 angka. Nomor dari Tahap 2 terisi otomatis jika tersedia.'}</small></label></fieldset>}{(['ayah','ibu'] as const).map(suffix=>{const meninggal=form[suffix+'_meninggal']==='true';return <fieldset key={suffix}><legend>Data {suffix}</legend><label className="registrasi-orang-tua-status"><input type="checkbox" checked={meninggal} onChange={e=>ubah(suffix+'_meninggal',String(e.target.checked))}/> Sudah meninggal</label><div className="registrasi-grid">{(meninggal?orangTua.slice(0,1):orangTua).map(k=>field(k,suffix))}{!meninggal&&alamatOrangTua(suffix)}</div></fieldset>})}{s1&&keduaWafat&&<fieldset><legend>Data wali</legend><div className="registrasi-grid">
 {field({key:'nama',label:'Nama lengkap wali'},'wali')}
 {field({key:'telepon',label:'Nomor telepon/WhatsApp wali',type:'tel',hint:'Contoh +628123456789.'},'wali')}
</div></fieldset>}
<fieldset><legend>{s1?'Keluarga':'Keluarga dan pendidikan terakhir'}</legend><div className="registrasi-grid"><label>Jumlah saudara kandung <span className="signup-wajib" aria-hidden="true">*</span><input type="number" min="0" max="30" required value={form.jumlah_saudara_kandung??''} onChange={e=>ubah('jumlah_saudara_kandung',e.target.value)}/><small>Isi jumlah saudara selain diri sendiri. Anak tunggal isi 0.</small></label>{!s1&&pendidikan.map(k=>field(k))}</div></fieldset>
{s1&&<>
 <fieldset><legend>Pendidikan calon dari Tahap 2</legend><dl className="registrasi-grid">
  <div><dt>Sekolah</dt><dd>{form.nama_institusi||'Belum tercatat'}</dd></div>
  <div><dt>Jenis sekolah</dt><dd>{form.jenis_pendidikan||'Belum tercatat'}</dd></div>
  <div><dt>Jurusan atau program keahlian</dt><dd>{form.jurusan_atau_prodi||'Belum tercatat'}</dd></div>
 </dl></fieldset>
</>}
{!tersimpan&&berkas.length>0&&<fieldset><legend>Berkas registrasi</legend><div className="registrasi-grid">
 {berkas.map(item=><div key={item.jenis}>
  {item.berkas_id?<><strong>{item.nama}</strong><p>Sudah tersimpan</p></>:
   <label>{item.nama}{item.wajib&&<span className="signup-wajib" aria-hidden="true"> *</span>}
    <input type="file" accept={item.format_berkas.join(',')} required={item.wajib} onChange={e=>{
     const file=e.target.files?.[0];
     setFileBaru(sebelum=>({...sebelum,[item.jenis]:file}));
     setBelumTersimpan(true);setPesan('');
    }}/>
    <small>{item.keterangan} Maksimal 6 MB.</small>
   </label>}
 </div>)}
</div></fieldset>}
</fieldset>{ubahMode&&<div className="registrasi-actions"><button type="submit" className="v2-primary" disabled={sibuk||nisnSibuk}>{sibuk?'Menyimpan…':'Simpan data Tahap 3'}</button></div>}</form></>}{tersimpan&&<BerkasTahap3Calon key={terpilih.id} db={db} id={terpilih.id} data={berkas} ubahData={setBerkas}/>} {(bolehIsi||nimAktif)&&<div className="registrasi-aktivasi">{nimAktif?<><p className="v2-success">NIM sudah aktif.</p><div className="registrasi-actions"><Link className="v2-primary" href="/calon/nim">Lihat NIM</Link>{pdfTersedia&&<SuratPenerimaanButton jenis="nim" pendaftaranId={terpilih.id}>Unduh bukti PDF</SuratPenerimaanButton>}</div>{emailAktivasi==='terkirim'?<p role="status">Email aktivasi telah dikirim.</p>:emailAktivasi==='mengirim'?<p role="status">Email aktivasi sedang diproses.</p>:<>{emailAktivasi==='gagal'&&<p role="status">Email aktivasi belum terkirim.</p>}<button type="button" disabled={sibuk} onClick={()=>void aktivasi()}>Kirim email aktivasi</button></>}</>:<><p>{sibuk?'Memproses data registrasi…':bolehAktivasi?'Data tersimpan. Lanjutkan apabila aktivasi belum selesai.':'NIM akan aktif setelah data wajib tersimpan.'}</p>{bolehAktivasi&&!sibuk&&<button type="button" onClick={()=>void aktivasi()}>Lanjutkan aktivasi</button>}</>}</div>}</>}</section></main>;
}
