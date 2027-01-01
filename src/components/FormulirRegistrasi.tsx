'use client';
import {PemilihTahun} from '@/components/PemilihTahun';
import {useOrbitBusy} from '@/components/OrbitDot';
import {kabarkanPerkembanganCalon} from '@/lib/perkembangan-calon';
import {useToast} from './Toast';
import {usePembaruanCalon} from './usePembaruanCalon';
import {registrasiTerverifikasi} from '@/lib/pembayaran-pmb';
import {Clock3,CircleCheck,ClipboardList,GraduationCap} from 'lucide-react';
import styles from './FormulirRegistrasi.module.css';
import {useEffect,useMemo,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {createPmbClient} from '@/lib/supabase';
import {useAkunPortal} from './PortalShell';
import {SuratPenerimaanButton} from './SuratPenerimaanButton';
import {PilihanWilayah} from './PilihanWilayah';
import {InputRupiah} from './InputRupiah';
import {BerkasTahap3Calon} from './BerkasTahap3';
import {bacaBerkasTahap3,hapusUnggahanCalon,unggahBerkasCalon,type BerkasTahap3,type UnggahanCalon} from '@/lib/berkas-calon';

type Pendaftaran={id:string;nomor:string;nama:string;asal_sekolah:string;kode_prodi:string;status:string;mundur_pada:string|null;hasil_pembiayaan:string|null;rincian_biaya:{tagihan_pertama?:number;individual?:unknown}|null};
type KontakKip={nisn?:string;nama_ayah:string;nama_ibu_kandung:string;telepon_seluler_ayah:string;whatsapp_ayah:string;telepon_seluler_ibu:string;whatsapp_ibu:string};
const formatInternasional=/^\+[1-9][0-9]{7,14}$/;
function kontakKip(...nomor:(string|undefined)[]){
 const pilihan=nomor.map(n=>{
  const asli=n?.trim()??'';
  if(!/^\+?\d+(?:[ -]\d+)*$/.test(asli))return asli;
  const rapi=asli.replace(/[ -]/g,'').replace(/^(?:0|62)(8[1-9]\d{7,10})$/,'+62$1');
  return formatInternasional.test(rapi)?rapi:asli;
 });
 return pilihan.find(n=>formatInternasional.test(n))??pilihan.find(Boolean)??'';
}
const bagianAlamat=['alamat','provinsi','kabupaten','kecamatan','desa_kelurahan'] as const;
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
 {key:'tahun_lulus',label:'Tahun lulus',type:'number',hint:'Ketik empat angka atau pilih tahun. Kosongkan jika belum lulus.'},
];

export function FormulirRegistrasi(){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]),akun=useAkunPortal();
 const [daftar,setDaftar]=useState<Pendaftaran[]>([]),[pilih,setPilih]=useState(''),[form,setForm]=useState<Record<string,string>>({});
 const [dariKip,setDariKip]=useState(false),[terverifikasi,setTerverifikasi]=useState(false);
 const [alamatCalon,setAlamatCalon]=useState<Record<string,string>>({});
 const [galatMuat,setGalatMuat]=useState('');
 const [muat,setMuat]=useState(true),[nimTerbit,setNimTerbit]=useState(false),[nimAktif,setNimAktif]=useState(false),[sibuk,setSibuk]=useOrbitBusy('Menyimpan data registrasi…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 const [nisnSibuk,setNisnSibuk]=useState(false),[nisnAsli,setNisnAsli]=useState('');
 const [belumTersimpan,setBelumTersimpan]=useState(false);
 const [teleponDiperiksa,setTeleponDiperiksa]=useState<Record<string,boolean>>({});
 const [galatIsian,setGalatIsian]=useState<Record<string,string>>({});
 const formRef=useRef<HTMLFormElement>(null);
 const galatRef=useRef<HTMLParagraphElement>(null);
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
 const versi=usePembaruanCalon();
 const router=useRouter();
 const diterima=daftar.filter(p=>p.status==='diterima'&&!p.mundur_pada);
 const terpilih=diterima.find(p=>p.id===pilih)??diterima[0];
 const bolehIsi=pdfTersedia&&!registrasiBelumLunas;
 useEffect(()=>{
  if(!galat||Object.keys(galatIsian).length)return;
  requestAnimationFrame(()=>{
   galatRef.current?.scrollIntoView({behavior:'smooth',block:'center'});
   galatRef.current?.focus({preventScroll:true});
  });
 },[galat,galatIsian]);

 useEffect(()=>{
  // Ikuti perkembangan selama menunggu. Jangan muat ulang isian atau file yang sedang diedit.
  if(!akun?.id||bolehIsi)return;
  let hidup=true;
  void (async()=>{
   const hasil=await db.from('pendaftaran')
    .select('id,nomor,nama,asal_sekolah,kode_prodi,status,mundur_pada,hasil_pembiayaan,rincian_biaya')
    .eq('pengguna_id',akun.id).order('dikirim_pada',{ascending:false});
   if(!hidup)return;
   if(hasil.error)throw hasil.error;
   const rows=(hasil.data??[]) as Pendaftaran[];
   const tersedia=rows.filter(p=>p.status==='diterima'&&!p.mundur_pada);
   const calon=tersedia.find(p=>p.id===pilih)??tersedia[0];
   if(!calon){
    setDaftar(rows);setGalatMuat('');return;
   }

   const id=calon.id;
   const [tagihan,nimStatus]=await Promise.all([
    db.from('tagihan').select('jenis,urutan,nominal,status,pembayar').eq('pendaftaran_id',id).in('jenis',['kuliah_pertama','ipi']),
    db.rpc('status_nim_pmb',{p_pendaftaran:id})
   ]);
   if(!hidup)return;
   if(tagihan.error||nimStatus.error)throw tagihan.error??nimStatus.error;
   const nim=nimStatus.data?.[0];
   const aktif=!!nim?.aktif;
   const adaPdf=!!nim?.ada_pdf;
   const awalKuliah=tagihan.data??[];
   const belumLunas=awalKuliah.some(t=>t.jenis==='kuliah_pertama'&&t.pembayar==='calon'&&t.nominal>0&&t.status!=='lunas');
   const terverifikasi=registrasiTerverifikasi(calon,awalKuliah);
   if(adaPdf&&!belumLunas||aktif){
    const [registrasi,kip,awal,dokumen,prodi,email]=await Promise.all([
     db.from('registrasi_lanjutan').select('*').eq('pendaftaran_id',id).maybeSingle(),
     db.from('data_kip_pendaftaran').select('nisn,nama_ayah,nama_ibu_kandung,telepon_seluler_ayah,whatsapp_ayah,telepon_seluler_ibu,whatsapp_ibu').eq('pendaftaran_id',id).maybeSingle(),
     db.from('data_awal_pendaftaran').select('jalur_masuk,jenis_sekolah,jurusan_sekolah,nisn,nisn_pengganti,status_kelulusan,tahun_lulus,alamat_tinggal,provinsi_tinggal,kabupaten_tinggal,kecamatan_tinggal,desa_kelurahan_tinggal').eq('pendaftaran_id',id).maybeSingle(),
     db.rpc('berkas_tahap3_pmb',{p_id:id}),
     db.from('program_studi').select('jenjang').eq('kode',calon.kode_prodi).maybeSingle(),
     aktif?db.from('penerbitan_nim_pmb').select('email_aktivasi_status').eq('pendaftaran_id',id).eq('status_nim','berlaku').maybeSingle():null
    ]);
    if(!hidup)return;
    const error=registrasi.error??kip.error??awal.error??dokumen.error??prodi.error;
    if(error)throw error;
    const khusus=awal.data?.jalur_masuk==='non_rpl'&&prodi.data?.jenjang==='S1';
    const lengkap=!!registrasi.data?.kelengkapan_s1_pada;
    const initial=Object.fromEntries(Object.entries(registrasi.data??{}).map(([key,value])=>[key,value==null?'':String(value)]));
    const k=kip.data as KontakKip|null;
    setAlamatCalon(Object.fromEntries(bagianAlamat.map(key=>[key,awal.data?.[`${key}_tinggal`]?.trim()??''])));
    setS1(khusus);setNisnWajib(prodi.data?.jenjang==='S1');
    setBerkas(dokumen.data??[]);
    setFileBaru({});setTeleponDiperiksa({});setDariKip(!!k&&!registrasi.data);
    setBelumTersimpan(false);setLengkapTersimpan(lengkap);setTersimpan(!!registrasi.data);
    setUbahMode(!registrasi.data||khusus&&!aktif&&!lengkap);setEmailAktivasi(email?.data?.email_aktivasi_status??'');
    const nisnAwal=awal.data?.nisn||k?.nisn||'';
    setNisnAsli(awal.data?.nisn_pengganti?'':nisnAwal);
    setForm({...initial,nisn:nisnAwal,nisn_pengganti:String(!!awal.data?.nisn_pengganti),
     nama_ayah:initial.nama_ayah||k?.nama_ayah||'',
     nama_ibu:initial.nama_ibu||k?.nama_ibu_kandung||'',
     telepon_ayah:registrasi.data?(initial.telepon_ayah??''):kontakKip(k?.whatsapp_ayah,k?.telepon_seluler_ayah),
     telepon_ibu:registrasi.data?(initial.telepon_ibu??''):kontakKip(k?.whatsapp_ibu,k?.telepon_seluler_ibu),
     tahun_lulus:initial.tahun_lulus??(awal.data?.status_kelulusan==='sudah_lulus'?String(awal.data.tahun_lulus??''):''),
     jenis_pendidikan:(khusus?awal.data?.jenis_sekolah:initial.jenis_pendidikan)||initial.jenis_pendidikan||'',
     nama_institusi:(khusus?calon.asal_sekolah:initial.nama_institusi)||initial.nama_institusi||calon.asal_sekolah||'',
     jurusan_atau_prodi:(khusus?awal.data?.jurusan_sekolah:initial.jurusan_atau_prodi)||initial.jurusan_atau_prodi||awal.data?.jurusan_sekolah||''
    });
   }
   setDaftar(rows);setGalatMuat('');
   setNimTerbit(!!nim?.terbit);setNimAktif(aktif);setPdfTersedia(adaPdf);
   setRegistrasiBelumLunas(belumLunas);setTerverifikasi(terverifikasi);
  })().catch(()=>{if(hidup)setGalatMuat('Status registrasi belum dapat dimuat. Silakan coba lagi.')})
    .finally(()=>{if(hidup)setMuat(false)});
  return()=>{hidup=false};
 },[db,akun?.id,pilih,versi,bolehIsi]);

 function pilihPendaftaran(id:string){
  setMuat(true);setPilih(id);setGalatMuat('');setGalat('');setPesan('');
  setGalatIsian({});
  setPdfTersedia(false);setNimAktif(false);setTersimpan(false);setBerkas([]);
 }
 function ubah(key:string,value:string){
  setBelumTersimpan(true);setForm(before=>({...before,[key]:value}));setPesan('');setGalat('');
  setGalatIsian(before=>{if(!before[key])return before;const berikut={...before};delete berikut[key];return berikut});
 }
 function tunjukkanIsian(daftarGalat:Record<string,string>,pesan:string){
  setGalat(pesan);setGalatIsian(daftarGalat);
  requestAnimationFrame(()=>{
   const target=Array.from(formRef.current?.querySelectorAll<HTMLElement>('[name]')??[])
    .find(element=>!!daftarGalat[element.getAttribute('name')??'']);
   target?.scrollIntoView({behavior:'smooth',block:'center'});
   target?.focus({preventScroll:true});
  });
 }
 async function pilihTanpaNisn(checked:boolean){
  if(!terpilih)return;
  setGalat('');setPesan('');setBelumTersimpan(true);
  setGalatIsian(before=>{const berikut={...before};delete berikut.nisn;return berikut});
  if(!checked){setForm(before=>({...before,nisn_pengganti:'false',nisn:nisnAsli}));return}
  const cadangan=form.nisn_pengganti==='true'?nisnAsli:form.nisn??'';setNisnAsli(cadangan);
  setForm(before=>({...before,nisn_pengganti:'true',nisn:''}));setNisnSibuk(true);
  try{const {data,error}=await db.rpc('alokasikan_nisn_pengganti_pmb',{p_pendaftaran:terpilih.id});if(error)throw Error(error.message);setForm(before=>({...before,nisn:String(data),nisn_pengganti:'true'}))}
  catch(e){setForm(before=>({...before,nisn:cadangan,nisn_pengganti:'false'}));setGalat(e instanceof Error?e.message:'Kode pengganti belum tersedia. Coba lagi.')}
  finally{setNisnSibuk(false)}
 }
 function alamatOrangTua(suffix:'ayah'|'ibu'){
  const bisaSalin=ubahMode&&bagianAlamat.every(key=>alamatCalon[key]&&!form[`${key}_${suffix}`]?.trim());
  function salinAlamat(){
   const alamat=Object.fromEntries(bagianAlamat.map(key=>[`${key}_${suffix}`,alamatCalon[key]]));
   setForm(before=>({...before,...alamat}));setBelumTersimpan(true);setPesan('');
  }
  return <>
   {bisaSalin&&<button type="button" style={{alignSelf:'center',justifySelf:'start'}} aria-label={`Gunakan alamat calon untuk ${suffix}`} onClick={salinAlamat}>Gunakan alamat calon</button>}
   <PilihanWilayah id={`alamat-${suffix}`} nilai={{provinsi:form[`provinsi_${suffix}`]??'',kabupaten:form[`kabupaten_${suffix}`]??'',kecamatan:form[`kecamatan_${suffix}`]??'',desa_kelurahan:form[`desa_kelurahan_${suffix}`]??''}} ubah={(t,nama)=>ubah(`${t}_${suffix}`,nama)}/>
  </>;
 }
 function field(k:Kolom,suffix=''){
  const key=suffix?`${k.key}_${suffix}`:k.key;
  const nomor=k.type==='tel';
  const nilai=form[key]??'';
  const galatNomor=nomor&&teleponDiperiksa[key]&&!!nilai.trim()&&!formatInternasional.test(nilai.trim());
  const pesanIsian=galatIsian[key]||(galatNomor?petunjukTelepon:'');
  const wajib=['nama_ayah','nama_ibu','jenis_pendidikan','nama_institusi','jurusan_atau_prodi','nama_wali','telepon_wali'].includes(key);
  return <label key={key} className={pesanIsian?styles.galatField:undefined}>{k.label}{wajib&&<span className="signup-wajib" aria-hidden="true"> *</span>}
   {key==='tahun_lulus'?<PemilihTahun min={1950} max={new Date().getFullYear()} value={nilai} onChange={v=>ubah(key,v)} error={!!pesanIsian} describedBy={pesanIsian?`galat-${key}`:undefined}/>:k.key==='penghasilan'?<InputRupiah label={k.label} nilai={nilai===''?null:Number(nilai)} kosong ubah={n=>ubah(key,n===null?'':String(n))}/>:<input type={k.type??'text'} min={k.type==='number'?'0':undefined}
    required={wajib} minLength={wajib?2:undefined}
    inputMode={nomor?'tel':k.type==='number'?'numeric':undefined}
    name={key} value={nilai} onChange={e=>ubah(key,e.target.value)}
    onBlur={nomor?()=>setTeleponDiperiksa(sebelum=>({...sebelum,[key]:true})):undefined}
    aria-invalid={!!pesanIsian||undefined} aria-describedby={pesanIsian?`galat-${key}`:undefined}/>}
    {ubahMode&&k.hint&&<small>{k.hint}</small>}
   {pesanIsian&&<small className={styles.galatText} id={`galat-${key}`}>{pesanIsian}</small>}
  </label>;
 }
 async function simpan(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!terpilih||!ubahMode||sibuk)return;
  const masalah:Record<string,string>={};
  if(nisnWajib&&(nisnSibuk||!/^[0-9]{10}$/.test(form.nisn??'')))masalah.nisn='Isi NISN dengan 10 angka atau pilih Tidak punya NISN.';
  for(const key of ['nama_ayah','nama_ibu',...(!s1?['jenis_pendidikan','nama_institusi','jurusan_atau_prodi']:[])]){
   if((form[key]?.trim().length??0)<2)masalah[key]='Isi minimal 2 karakter.';
  }
  if(!/^(?:[0-9]|[12][0-9]|30)$/.test(form.jumlah_saudara_kandung??''))masalah.jumlah_saudara_kandung='Isi angka 0 sampai 30. Anak tunggal isi 0.';
  if(!s1&&form.tahun_lulus&&(!/^\d{4}$/.test(form.tahun_lulus)||Number(form.tahun_lulus)<1950||Number(form.tahun_lulus)>new Date().getFullYear()))
   masalah.tahun_lulus='Isi tahun lulus empat angka yang sesuai.';
  if(s1){
   if(keduaWafat&&((form.nama_wali?.trim().length??0)<2||!formatInternasional.test(form.telepon_wali?.trim()??''))){
    if((form.nama_wali?.trim().length??0)<2)masalah.nama_wali='Isi nama wali minimal 2 karakter.';
    if(!formatInternasional.test(form.telepon_wali?.trim()??''))masalah.telepon_wali=petunjukTelepon;
   }
   if(!keduaWafat&&!(['ayah','ibu'] as const).some(suffix=>form[suffix+'_meninggal']!=='true'&&form['telepon_'+suffix]?.trim())){
    masalah[form.ayah_meninggal==='true'?'telepon_ibu':'telepon_ayah']='Isi minimal satu nomor orang tua yang masih hidup.';
   }
  }
  for(const item of berkas){
   const file=fileBaru[item.jenis];
   if(item.wajib&&!item.berkas_id&&!file)masalah['berkas-'+item.jenis]='Unggah '+item.nama+'.';
   if(file&&(!item.format_berkas.includes(file.type)||file.size<1||file.size>6291456)){
    masalah['berkas-'+item.jenis]='Format tidak sesuai atau ukuran melebihi 6 MB.';
   }
  }
  const salah=(['ayah','ibu'] as const).filter(suffix=>{
   const nomor=form[`telepon_${suffix}`]?.trim();
   return form[`${suffix}_meninggal`]!=='true'&&!!nomor&&!formatInternasional.test(nomor);
  });
  if(salah.length){
   setTeleponDiperiksa({telepon_ayah:true,telepon_ibu:true});
   for(const suffix of salah)masalah['telepon_'+suffix]=petunjukTelepon;
  }
  for(const input of Array.from(formRef.current?.querySelectorAll<HTMLInputElement>('input[name]')??[])){
   if(input.willValidate&&!input.validity.valid&&!masalah[input.name])masalah[input.name]=input.validationMessage;
  }
  if(Object.keys(masalah).length){tunjukkanIsian(masalah,'Periksa isian yang ditandai merah, lalu simpan kembali.');return}
  setGalatIsian({});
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
    catch(e){
     setGalat(e instanceof Error?e.message:'Aktivasi belum dapat diproses.');
     toast('galat','Data tersimpan, tetapi NIM belum aktif. Coba aktivasi lagi.');
    }
   }else{
    kabarkanPerkembanganCalon();
    toast('sukses','Perubahan data registrasi berhasil disimpan.');
   }
  }catch(e){
   toast('galat','Data registrasi gagal disimpan. Periksa pesan pada formulir.');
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
  // Fungsi ini juga dipakai untuk mengirim ulang email saat NIM sudah aktif.
  if(!nimAktif){
   toast('sukses','NIM Anda berhasil diaktifkan.');
   router.replace('/calon');
  }else if(hasil.email==='terkirim')toast('sukses','Email aktivasi sudah dikirim.');
  else if(hasil.email==='gagal')toast('galat','Email aktivasi belum terkirim.');
  else toast('info','Pengiriman email aktivasi sedang diproses.');
 }
 async function aktivasi(){
  if(!terpilih||sibuk||!nimAktif&&!bolehAktivasi)return;
  setSibuk(true);setGalat('');
  try{await prosesAktivasi(terpilih.id)}
  catch(e){
   setGalat(e instanceof Error?e.message:'Aktivasi belum dapat diproses.');
   toast('galat',nimAktif?'Email aktivasi belum terkirim.':'Aktivasi NIM belum berhasil.');
  }
  finally{setSibuk(false)}
 }
 const terakhir=daftar[0];
 const ditutup=!!terakhir?.mundur_pada||terakhir?.status==='ditolak';
 const tungguTagihan=!nimTerbit&&!terverifikasi;
 const status=!terpilih
  ? !terakhir?'Belum ada pendaftaran':ditutup?'Pendaftaran ditutup':'Menunggu keputusan penerimaan'
  : nimAktif?'NIM sudah aktif.'
  : registrasiBelumLunas?'Registrasi belum lunas'
  : bolehIsi?bolehAktivasi?'Lanjutkan aktivasi NIM':'Aktifkan NIM Anda'
  : nimTerbit?'Bukti NIM sedang disiapkan'
  : tungguTagihan?'Menunggu konfirmasi registrasi':'Menunggu penerbitan NIM';
 const Ikon=nimAktif?CircleCheck:bolehIsi?GraduationCap:!terpilih&&!terakhir?ClipboardList:Clock3;

 return <main className="v2-main">
  <h1>Registrasi &amp; NIM</h1>
  <section className="v2-panel registrasi-lanjutan">
   {muat?<p role="status">Memuat status registrasi…</p>:galatMuat?<div>
    <p className="v2-error" role="alert">{galatMuat}</p>
    <button type="button" onClick={kabarkanPerkembanganCalon}>Coba lagi</button>
   </div>:<>
    {diterima.length>1&&<label>Pendaftaran
     <select value={terpilih?.id} disabled={sibuk||nisnSibuk} onChange={e=>pilihPendaftaran(e.target.value)}>
      {diterima.map(p=><option key={p.id} value={p.id}>{p.nomor} · {p.nama}</option>)}
     </select>
    </label>}
    <div className={styles.ringkasan}>
     <span className={styles.ikon}><Ikon size={22} aria-hidden="true"/></span>
     <div>
      <h2 aria-live="polite">{status}</h2>
      {terpilih&&diterima.length===1&&<div className={styles.identitas}><strong>{terpilih.nama}</strong> · No. pendaftaran {terpilih.nomor}</div>}
     </div>
    </div>
    {!terpilih?<div className={styles.langkah}>
     <p>{!terakhir?'Daftar terlebih dahulu untuk mengikuti seleksi mahasiswa baru.':ditutup?'Registrasi dan aktivasi NIM tidak tersedia untuk pendaftaran ini.':'Setelah Anda diterima di PMB, langkah registrasi akan tampil di sini.'}</p>
     <Link className="v2-back-link" href="/calon/pendaftaran">{terakhir?'Lihat pendaftaran':'Mulai pendaftaran'}</Link>
    </div>:<>
     {nimAktif&&<div className={styles.langkah}>
      <div className="registrasi-actions">
       <Link className="v2-primary" href="/calon/nim">Lihat NIM</Link>
       {pdfTersedia&&<SuratPenerimaanButton jenis="nim" pendaftaranId={terpilih.id}>Unduh bukti PDF</SuratPenerimaanButton>}
      </div>
      {emailAktivasi==='terkirim'?<p role="status">Email aktivasi telah dikirim.</p>:emailAktivasi==='mengirim'?<p role="status">Email aktivasi sedang diproses.</p>:<>
       {emailAktivasi==='gagal'&&<p role="status">Email aktivasi belum terkirim.</p>}
       <button type="button" disabled={sibuk} onClick={()=>void aktivasi()}>Kirim email aktivasi</button>
      </>}
     </div>}
     {galat&&<p ref={galatRef} className="v2-error" role="alert" tabIndex={-1}>{galat}</p>}
     {pesan&&<p className="v2-success" role="status">{pesan}</p>}
     {!bolehIsi?<div className={styles.langkah}>
      {registrasiBelumLunas?<><p>{nimAktif?'Masih ada tagihan registrasi yang perlu diselesaikan.':'Aktivasi NIM tersedia setelah tagihan registrasi pertama lunas dan Admisi menerbitkan NIM.'}</p>
       <Link className="v2-primary" href="/calon/tagihan">Lihat tagihan</Link></>
       :nimAktif?<p>Admisi sedang menyiapkan bukti registrasi Anda.</p>
       :tungguTagihan?<><p>Periksa status tagihan registrasi pertama di menu Pembayaran.</p>
        <Link className="v2-back-link" href="/calon/tagihan">Lihat tagihan</Link></>
       :<>
        <p>{nimTerbit?'NIM Anda sudah terbit. Formulir aktivasi akan muncul di sini setelah bukti registrasi siap.':'Admisi UTDI sedang menyiapkan Nomor Induk Mahasiswa (NIM) Anda. Formulir aktivasi akan muncul otomatis di sini.'}</p>
        <Link className="v2-back-link" href="/calon">Kembali ke Beranda</Link>
       </>}
     </div>:<>
      {!nimAktif&&(bolehAktivasi?<div className={styles.langkah}>
       <p>{sibuk?'Memproses aktivasi NIM…':'Data registrasi sudah tersimpan. Lanjutkan aktivasi untuk membuka NIM Anda.'}</p>
       {!sibuk&&<button type="button" className="v2-primary" onClick={()=>void aktivasi()}>Lanjutkan aktivasi</button>}
      </div>:<p>Lengkapi data {s1?'keluarga':'keluarga dan pendidikan'}{!tersimpan&&berkas.some(b=>b.wajib&&!b.berkas_id)?' dan unggah berkas wajib':''}. NIM aktif otomatis setelah data tersimpan.</p>)}
     </>}
     {tersimpan&&<BerkasTahap3Calon key={terpilih.id} db={db} id={terpilih.id} data={berkas} ubahData={setBerkas}/>}
     {bolehIsi&&<>
      <div className={styles.judulForm}>
       <h2>Data registrasi</h2>
       {!ubahMode&&<button type="button" disabled={sibuk} onClick={()=>{setUbahMode(true);setGalat('');setPesan('')}}>Ubah</button>}
      </div>
      {dariKip&&!tersimpan&&<p>Periksa kembali nama dan nomor telepon orang tua yang terisi dari pendaftaran KIP Kuliah.</p>}
      <form ref={formRef} noValidate onSubmit={e=>void simpan(e)}>
      <fieldset className={ubahMode?"registrasi-isian":"registrasi-isian is-locked"} disabled={!ubahMode||sibuk} aria-label="Isian registrasi">
      {ubahMode&&<p className="v2-note">Untuk alamat orang tua, pilih wilayah mulai dari provinsi hingga desa atau kelurahan.</p>}
        {ubahMode&&s1&&<p><span className="signup-wajib">*</span> wajib diisi. {keduaWafat?'Isi nama dan satu nomor telepon atau WhatsApp wali.':'Isi minimal satu nomor telepon atau WhatsApp orang tua yang masih hidup.'}</p>}
        {nisnWajib&&<fieldset>
       <legend>NISN calon</legend>
       {ubahMode&&<p>Cari NISN melalui <a href="https://nisn.data.kemendikdasmen.go.id/" target="_blank" rel="noopener noreferrer">situs resmi Kemendikdasmen ↗</a>.</p>}
       <label className="registrasi-orang-tua-status"><input type="checkbox" checked={form.nisn_pengganti==='true'} disabled={nisnSibuk} onChange={e=>void pilihTanpaNisn(e.target.checked)}/> Tidak punya NISN</label>
       <label className={galatIsian.nisn?styles.galatField:undefined}>{form.nisn_pengganti==='true'?'Kode pengganti NISN':'NISN'} <span className="signup-wajib" aria-hidden="true">*</span>
        <input name="nisn" required inputMode="numeric" pattern="[0-9]{10}" minLength={10} maxLength={10} value={form.nisn??''} readOnly={form.nisn_pengganti==='true'} aria-invalid={!!galatIsian.nisn||undefined} aria-describedby={galatIsian.nisn?'galat-nisn':ubahMode?'petunjuk-nisn-tahap3':undefined} onChange={e=>ubah('nisn',e.target.value.replace(/\D/g,'').slice(0,10))}/>
        {ubahMode&&<small id="petunjuk-nisn-tahap3">{nisnSibuk?'Menyiapkan kode pengganti…':form.nisn_pengganti==='true'?'Kode internal PMB diberikan otomatis oleh sistem; bukan NISN resmi kementerian.':'Nomor Induk Siswa Nasional, 10 angka. Nomor dari pendaftaran terisi otomatis jika tersedia.'}</small>}
        {galatIsian.nisn&&<small className={styles.galatText} id="galat-nisn">{galatIsian.nisn}</small>}
       </label>
      </fieldset>}
        {(['ayah','ibu'] as const).map(suffix=>{const meninggal=form[suffix+'_meninggal']==='true';return <fieldset key={suffix}><legend>Data {suffix}</legend><label className="registrasi-orang-tua-status"><input type="checkbox" checked={meninggal} onChange={e=>ubah(suffix+'_meninggal',String(e.target.checked))}/> Sudah meninggal</label><div className="registrasi-grid">{(meninggal?orangTua.slice(0,1):orangTua).map(k=>field(k,suffix))}{!meninggal&&alamatOrangTua(suffix)}</div></fieldset>})}
      {s1&&keduaWafat&&<fieldset><legend>Data wali</legend><div className="registrasi-grid">
       {field({key:'nama',label:'Nama lengkap wali'},'wali')}
       {field({key:'telepon',label:'Nomor telepon/WhatsApp wali',type:'tel',hint:'Contoh +628123456789.'},'wali')}
      </div></fieldset>}
      <fieldset><legend>{s1?'Keluarga':'Keluarga dan pendidikan terakhir'}</legend><div className="registrasi-grid"><label className={galatIsian.jumlah_saudara_kandung?styles.galatField:undefined}>Jumlah saudara kandung <span className="signup-wajib" aria-hidden="true">*</span><input name="jumlah_saudara_kandung" type="number" min="0" max="30" required value={form.jumlah_saudara_kandung??''} aria-invalid={!!galatIsian.jumlah_saudara_kandung||undefined} aria-describedby={galatIsian.jumlah_saudara_kandung?'galat-jumlah-saudara':undefined} onChange={e=>ubah('jumlah_saudara_kandung',e.target.value)}/>{ubahMode&&<small>Isi jumlah saudara selain diri sendiri. Anak tunggal isi 0.</small>}{galatIsian.jumlah_saudara_kandung&&<small className={styles.galatText} id="galat-jumlah-saudara">{galatIsian.jumlah_saudara_kandung}</small>}</label>{!s1&&pendidikan.map(k=>field(k))}</div></fieldset>
      {s1&&<>
       <fieldset><legend>Data pendidikan dari pendaftaran</legend><dl className="registrasi-grid">
        <div><dt>Sekolah</dt><dd>{form.nama_institusi||'Belum tercatat'}</dd></div>
        <div><dt>Jenis sekolah</dt><dd>{form.jenis_pendidikan||'Belum tercatat'}</dd></div>
        <div><dt>Jurusan atau program keahlian</dt><dd>{form.jurusan_atau_prodi||'Belum tercatat'}</dd></div>
        {form.tahun_lulus&&<div><dt>Tahun lulus</dt><dd>{form.tahun_lulus}</dd></div>}
       </dl></fieldset>
      </>}
{!tersimpan&&berkas.length>0&&<fieldset><legend>Berkas registrasi</legend><div className="registrasi-grid">
 {berkas.map(item=><div key={item.jenis}>
  {item.berkas_id?<><strong>{item.nama}</strong><p>
   {item.status==='sesuai'&&item.revisi===null?'Sudah diverifikasi di KIP.':'Menggunakan berkas dari pendaftaran.'}
  </p></>:
   <label className={galatIsian['berkas-'+item.jenis]?styles.galatField:undefined}>{item.nama}{item.wajib&&<span className="signup-wajib" aria-hidden="true"> *</span>}
    <input name={'berkas-'+item.jenis} type="file" accept={item.format_berkas.join(',')} required={item.wajib} aria-invalid={!!galatIsian['berkas-'+item.jenis]||undefined} aria-describedby={galatIsian['berkas-'+item.jenis]?'galat-berkas-'+item.jenis:undefined} onChange={e=>{
     const file=e.target.files?.[0];
     setFileBaru(sebelum=>({...sebelum,[item.jenis]:file}));
     setGalatIsian(sebelum=>{const berikut={...sebelum};delete berikut['berkas-'+item.jenis];return berikut});
     setBelumTersimpan(true);setPesan('');setGalat('');
    }}/>
    <small>{item.keterangan} Maksimal 6 MB.</small>
    {galatIsian['berkas-'+item.jenis]&&<small className={styles.galatText} id={'galat-berkas-'+item.jenis}>{galatIsian['berkas-'+item.jenis]}</small>}
   </label>}
 </div>)}
</div></fieldset>}
      </fieldset>
      {ubahMode&&<div className="registrasi-actions">
       <button type="submit" className="v2-primary" disabled={sibuk||nisnSibuk}>{sibuk?'Menyimpan…':nimAktif?'Simpan perubahan':'Simpan dan aktifkan NIM'}</button>
      </div>}
      </form>
     </>}
    </>}
   </>}
  </section>
 </main>;
}
