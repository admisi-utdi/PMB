'use client';
import {PemilihWaktu} from '@/components/PemilihWaktu';
import {useToast} from './Toast';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {useOrbitBusy} from '@/components/OrbitDot';
import {InputRupiah,formatNominal} from './InputRupiah';
import {labelMatriks} from '@/lib/matriks-pilihan';
import PaketMatriks,{kunciPaket,type PilihanBiayaMatriks,type GelombangPaket} from './PaketMatriks';
import TarifKipS1 from './TarifKipS1';
import styles from './PaketBelumTarif.module.css';
import {Eye,Pencil} from 'lucide-react';
import {MenuAksi} from './MenuAksi';

export type Paket={id:string;konfigurasi_id:string;gelombang_id:string|null;kode_prodi:string;nama:string;kelompok:'rpl'|'karyawan'|'kerjasama'|'kip'|'mandiri';program:string;hasil:'langsung'|'menunggu'|'lolos'|'tidak_lolos';jalur:'rpl'|'non_rpl';kategori_rpl:'internal'|'eksternal'|null;kelas:'reguler'|'karyawan';cara_kuliah:'tatap_muka'|'smart_learning'|'hybrid';sumber_pembiayaan:string;pembayar:'calon'|'mitra'|'program';biaya_daftar:number;ipi:number;kemahasiswaan:number;anvullen_per_sks:number;biaya_berkala:number;satuan_berkala:'bulan'|'semester'|'tahun'|'sekali';bulan_awal:number;ipi_saat_daftar:boolean;tunggu_hasil:boolean;syarat:string;aktif:boolean};
type Gelombang={id:string;nama:string;mulai:string;selesai:string;aktif:boolean;potongan_ipi_persen:number};
const rp=(n:number)=>'Rp'+formatNominal(n);
const lokal=(iso:string)=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(iso)).replace(' ','T');
const utc=(value:string)=>new Date(value+':00+07:00').toISOString();
const hasilLabel={langsung:'Langsung berlaku',menunggu:'Pengajuan KIP',lolos:'KIP lolos',tidak_lolos:'KIP tidak lolos · tarif subsidi'};
const unitLabel={bulan:'Bulanan',semester:'Semesteran',sekali:'Sekaligus',tahun:'Tahunan'};

export function PengaturanPaket({konfigurasi,prodi,bukaReguler,onEditingChange}:{konfigurasi:{id:string;status:string};prodi:{kode:string;nama:string;jenjang:string}[];bukaReguler:()=>void;onEditingChange?:(value:boolean)=>void}){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]);
 const [paket,setPaket]=useState<Paket[]>([]),[context,setContext]=useState<PilihanBiayaMatriks|null>(null);
 const [gelombangKip,setGelombangKip]=useState<GelombangPaket[]|null>(null);
 const [pilih,setPilih]=useState<Paket|null>(null),[sebelum,setSebelum]=useState<Paket|null>(null),[edit,setEdit]=useState(false),[lekat,setLekat]=useState(false),[review,setReview]=useState(false);
 const [sibuk,setSibuk]=useOrbitBusy('Menyimpan biaya paket…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 const rancangan=konfigurasi.status==='rancangan',locked=!rancangan||!edit||sibuk;
 async function muat(){const r=await db.from('paket_biaya_pmb').select('*').eq('konfigurasi_id',konfigurasi.id).order('nama');if(r.error)throw Error(r.error.message);setPaket(r.data??[])}
 useEffect(()=>{setPilih(null);setContext(null);void muat().catch(e=>setGalat(e.message))},[db,konfigurasi.id]);
 function ubah(p:Partial<Paket>){setPilih(v=>v?{...v,...p,...((p.ipi??v.ipi)>0?{kemahasiswaan:0}:{})}:v);setReview(false);if(p.ipi&&p.ipi>0)setLekat(false)}
 function isi(row:PilihanBiayaMatriks,hasil:Paket['hasil']=row.baris.dana==='kip'?'menunggu':'langsung'){
  if(row.dasar){bukaReguler();return}
  const r=row.baris,j=prodi.find(p=>p.kode===r.kode)?.jenjang??'S1';
  const found=paket.filter(p=>kunciPaket(p,j)===r.kunci&&p.hasil===hasil&&(p.gelombang_id===null||p.gelombang_id===row.gelombang.id)).sort((a,b)=>Number(b.aktif)-Number(a.aktif)||Number(!!b.gelombang_id)-Number(!!a.gelombang_id))[0];
  const kel:Paket['kelompok']=r.dana==='kip'?'kip':r.dana==='kerjasama'?'kerjasama':r.jalur==='rpl'?'rpl':r.kelas==='karyawan'?'karyawan':'mandiri';
  const value:Paket=found??{
   id:'',konfigurasi_id:konfigurasi.id,gelombang_id:row.gelombang.id,kode_prodi:r.kode,
   nama:[r.kode,labelMatriks[r.jalur],r.asal==='-'?'':labelMatriks[r.asal],labelMatriks[r.kelas],labelMatriks[r.dana],r.dana==='kip'?hasilLabel[hasil]:labelMatriks[r.bayar]].filter(Boolean).join(' · '),
   kelompok:kel,program:r.dana==='kip'?'KIP':'',hasil,jalur:r.jalur as Paket['jalur'],kategori_rpl:r.asal==='-'?null:r.asal as Paket['kategori_rpl'],
   kelas:r.kelas==='-'?'reguler':r.kelas as Paket['kelas'],cara_kuliah:'tatap_muka',sumber_pembiayaan:labelMatriks[r.dana],
   pembayar:hasil==='lolos'?'program':'calon',biaya_daftar:0,ipi:0,kemahasiswaan:0,anvullen_per_sks:0,
   biaya_berkala:0,satuan_berkala:r.dana==='kip'?'bulan':r.bayar==='bulanan'?'bulan':r.bayar==='lunas'?'sekali':'semester',
   bulan_awal:3,ipi_saat_daftar:false,tunggu_hasil:hasil==='menunggu',syarat:'',aktif:false
  };
  setContext(row);setPilih(value);setSebelum(found??null);setLekat(value.ipi===0&&value.kemahasiswaan>0);setEdit(!found&&rancangan);setReview(false);setGalat('');setPesan('');
  requestAnimationFrame(()=>document.getElementById('editor-paket')?.scrollIntoView({behavior:'smooth',block:'start'}));
 }
 async function simpan(){
  if(!pilih||!context)return;setSibuk(true);setGalat('');setPesan('');
  try{
   const data={...pilih,kemahasiswaan:pilih.ipi>0||!lekat?0:pilih.kemahasiswaan,kunci_matriks:context.baris.kunci,...(sebelum?{sebelum}:{})};
   const r=await db.rpc('simpan_paket_biaya_pmb',{p_data:data});if(r.error)throw Error(r.error.message);
   const saved=await db.from('paket_biaya_pmb').select('*').eq('id',r.data).single();if(saved.error)throw Error(saved.error.message);
   setPilih(saved.data);setSebelum(saved.data);setEdit(false);await muat();
   toast('sukses','Biaya paket tersimpan di rancangan.');
   setPesan('Biaya tersimpan di rancangan. Periksa Pratinjau Biaya, lalu Terbitkan agar berlaku untuk calon.');
  }catch(e){setGalat(e instanceof Error?e.message:String(e))}finally{setSibuk(false)}
 }
 useEffect(()=>{onEditingChange?.(rancangan&&(!!gelombangKip||edit&&!!pilih));return()=>onEditingChange?.(false)},[edit,!!pilih,gelombangKip,rancangan,onEditingChange]);
 const s2=prodi.find(p=>p.kode===pilih?.kode_prodi)?.jenjang==='S2';
 const tanpaIpi=s2||pilih?.jalur==='rpl'||pilih?.kelas==='karyawan';
 const lolos=pilih?.kelompok==='kip'&&pilih.hasil==='lolos';
 const menunggu=pilih?.kelompok==='kip'&&pilih.hasil==='menunggu';
 const subsidi=pilih?.kelompok==='kip'&&pilih.hasil==='tidak_lolos';
 if(gelombangKip)return <TarifKipS1 konfigurasi={konfigurasi} prodi={prodi} paket={paket} gelombang={gelombangKip}
  tutup={()=>setGelombangKip(null)} simpan={async(kode,tarif,sebelum)=>{
   const {data,error}=await db.rpc('simpan_tarif_kip_s1',{p_konfigurasi:konfigurasi.id,p_prodi:kode,p_tarif:tarif,p_sebelum:sebelum});
   if(error)throw Error(error.message);
   toast('sukses','Tarif KIP tersimpan di rancangan.');
   setPesan('Tarif KIP untuk '+data+' prodi S1 di semua gelombang tersimpan di rancangan. Periksa Pratinjau sebelum menerbitkan.');
   await muat().catch(()=>setGalat('Tarif tersimpan. Muat ulang halaman untuk melihat perubahan.'));
   setGelombangKip(null);
  }}/>;
 return <div className="paket-admin">
  <h2>Biaya paket dari Matriks</h2>
  <p>Prodi, jalur, kelas, pembiayaan, dan skema bayar ditentukan sekali di Matriks. Di sini admin melengkapi nominal biaya. Tarif Prodi dan potongan yang sudah ada tetap digunakan oleh kombinasi tarif dasar.</p>
  {galat&&<p className="v2-error" role="alert">{galat}</p>}{pesan&&<p className="v2-success" role="status">{pesan}</p>}
  <PaketMatriks id={konfigurasi.id} prodi={prodi} paket={paket} pilih={r=>isi(r)} terkunci={sibuk||edit&&!!pilih} rancangan={rancangan}
   bukaKip={waves=>{setPilih(null);setContext(null);setPesan('');setGalat('');setGelombangKip(waves)}}/>
  {pilih&&context&&<section id="editor-paket" className="paket-editor" aria-label="Detail biaya paket">
   <div className="paket-editor-head"><h3>{pilih.id?'Detail biaya':'Lengkapi biaya'}</h3><button disabled={sibuk} onClick={()=>{setPilih(null);setContext(null)}}>Tutup</button></div>
   <div className={styles.locked}>
    <dl className={styles.identity}>{[
     ['Program studi',prodi.find(p=>p.kode===pilih.kode_prodi)?.nama??pilih.kode_prodi],
     ['Jalur masuk',labelMatriks[pilih.jalur]+(pilih.kategori_rpl?' · '+labelMatriks[pilih.kategori_rpl]:'')],
     ['Kelas',s2?'S2 tanpa kelas':labelMatriks[pilih.kelas]],
     ['Pembiayaan',labelMatriks[context.baris.dana]],['Skema bayar',context.baris.dana==='kip'?'Sesuai hasil KIP':unitLabel[pilih.satuan_berkala]],
     ['Gelombang',pilih.gelombang_id?context.gelombang.nama:'Semua gelombang']
    ].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <small>Identitas mengikuti Matriks. {pilih.gelombang_id?'Perubahan biaya berlaku untuk gelombang ini.':'Paket yang sudah ada ini digunakan bersama oleh semua gelombang.'}</small>
   </div>
   {pilih.kelompok==='kip'&&<label>Biaya berdasarkan hasil KIP<select aria-label="Hasil KIP paket" value={pilih.hasil} disabled={edit||sibuk} onChange={e=>isi(context,e.target.value as Paket['hasil'])}>
    {(['menunggu','lolos','tidak_lolos'] as const).map(h=><option key={h} value={h}>{hasilLabel[h]}</option>)}
   </select><small>Tarif subsidi digunakan setelah verifikasi ulang admin. Mandiri normal tetap mengikuti tarif prodi.</small></label>}
   {!edit&&rancangan&&<button onClick={()=>{setEdit(true);setReview(false)}}>Edit biaya</button>}
   <fieldset disabled={locked} className="paket-fieldset"><legend>Komponen biaya</legend>
    <div className="v2-form">
     <label>Nama paket<input value={pilih.nama} onChange={e=>ubah({nama:e.target.value})}/></label>
     <label>Program / mitra<input value={pilih.program} disabled={pilih.kelompok==='kip'} onChange={e=>ubah({program:e.target.value})}/></label>
     <label>Cara kuliah<select value={pilih.cara_kuliah} onChange={e=>ubah({cara_kuliah:e.target.value as Paket['cara_kuliah']})}><option value="tatap_muka">Tatap muka</option><option value="smart_learning">Smart Learning</option><option value="hybrid">Hybrid</option></select></label>
     <label>Pembayar<select value={pilih.pembayar} disabled={lolos} onChange={e=>ubah({pembayar:e.target.value as Paket['pembayar']})}><option value="calon">Calon mahasiswa</option><option value="mitra">Mitra</option><option value="program">Program pembiayaan</option></select></label>
     {([['biaya_daftar','Biaya daftar'],['ipi','IPI sekali bayar'],['anvullen_per_sks','Anvullen per SKS'],['biaya_berkala',pilih.satuan_berkala==='sekali'?'Total SPP sampai lulus':pilih.satuan_berkala==='semester'?'SPP per semester':pilih.satuan_berkala==='tahun'?'SPP per tahun':'SPP per bulan']] as const).filter(([k])=>k!=='anvullen_per_sks'||pilih.jalur==='rpl').map(([key,label])=><label key={key}>{label}<InputRupiah label={label} nilai={pilih[key]} disabled={locked||lolos||menunggu&&key!=='biaya_daftar'||key==='ipi'&&tanpaIpi} ubah={n=>ubah({[key]:n??0})}/>{key==='ipi'&&tanpaIpi&&<small>Paket RPL, malam, dan S2 tanpa IPI.</small>}</label>)}
     {pilih.ipi>0?<p>Dana kemahasiswaan sudah termasuk dalam IPI, sehingga tidak ditambahkan sebagai tagihan terpisah.</p>:<div className={styles.optionGroup}><label className={styles.optionLabel}><input type="checkbox" aria-describedby="paket-kemahasiswaan-hint" checked={lekat} disabled={lolos||menunggu} onChange={e=>{setLekat(e.target.checked);if(!e.target.checked)ubah({kemahasiswaan:0});setReview(false)}}/><span>Kenakan dana kemahasiswaan</span></label>{lekat&&<label>Nominal dana kemahasiswaan<InputRupiah label="Nominal dana kemahasiswaan" nilai={pilih.kemahasiswaan} disabled={locked||lolos||menunggu} ubah={n=>ubah({kemahasiswaan:n??0})}/></label>}<small id="paket-kemahasiswaan-hint" className={styles.optionHint}>Tanpa IPI: ditagih sekali pada tagihan registrasi pertama.</small></div>}
     {pilih.satuan_berkala==='bulan'&&!lolos&&!menunggu&&<label>Jumlah bulan pada tagihan pertama<input aria-label="Jumlah bulan pada tagihan pertama" type="number" min="1" max="12" value={pilih.bulan_awal} onChange={e=>ubah({bulan_awal:Number(e.target.value)})}/><small>Isi 1 untuk menonaktifkan pembayaran 3 bulan di awal. SPP awal: {rp(pilih.biaya_berkala*pilih.bulan_awal)}.</small></label>}
    </div>
    {lolos&&<p>KIP lolos: seluruh komponen Rp0 dan dibayar program.</p>}
    {subsidi&&<p>{pilih.biaya_berkala>0?'Tagihan pertama subsidi '+rp(pilih.ipi+pilih.kemahasiswaan+pilih.biaya_berkala*pilih.bulan_awal)+'.':'Isi SPP per bulan lebih dari Rp0 sebelum mengaktifkan subsidi.'}</p>}
    {menunggu&&<p>Isi biaya daftar dengan 0 untuk pendaftaran gratis. Nominal di atas 0 menjadi tagihan saat pendaftaran dikirim. Tagihan kuliah menunggu hasil KIP.</p>}
    {pilih.satuan_berkala==='sekali'&&<p>SPP dibayar sekaligus sampai lulus. Tidak ada tagihan SPP berkala berikutnya.</p>}
    <label>Keterangan / syarat<input value={pilih.syarat} onChange={e=>ubah({syarat:e.target.value})}/></label>
    <div className={styles.readiness}>
     <div className={styles.optionGroup}>
      <label className={styles.optionLabel}><input type="checkbox" aria-describedby="paket-ready-hint" checked={pilih.aktif} onChange={e=>ubah({aktif:e.target.checked})}/><span>Biaya siap digunakan</span></label>
      <small id="paket-ready-hint" className={styles.optionHint}>Jika belum dicentang, biaya tersimpan sebagai rancangan. Agar dapat dipilih calon, centang kombinasi di Matriks dan terbitkan rancangan.</small>
     </div>
     {edit&&pilih.aktif&&<label className={styles.optionLabel}><input type="checkbox" checked={review} onChange={e=>setReview(e.target.checked)}/><span>Saya sudah memeriksa nominal, termasuk komponen Rp0 dan tagihan pertama.</span></label>}
    </div>
   </fieldset>
   {edit&&<div className="v2-toolbar"><button className="v2-primary" disabled={locked||pilih.nama.trim().length<3||pilih.aktif&&(!review||subsidi&&pilih.biaya_berkala<=0)||lekat&&pilih.ipi===0&&pilih.kemahasiswaan<=0||!Number.isInteger(pilih.bulan_awal)||pilih.bulan_awal<1||pilih.bulan_awal>12} onClick={()=>void simpan()}>Simpan biaya</button><button disabled={sibuk} onClick={()=>{if(sebelum){setPilih(sebelum);setLekat(sebelum.ipi===0&&sebelum.kemahasiswaan>0);setEdit(false)}else{setPilih(null);setContext(null)}}}>Batal</button></div>}
  </section>}
 </div>;
}

export function PengaturanGelombang({konfigurasi,prodi}:{konfigurasi:{id:string;status:string};prodi:{kode:string;nama:string;jenjang:string}[]}){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]),[data,setData]=useState<Gelombang[]>([]),[form,setForm]=useState<Gelombang|null>(null),[sibuk,setSibuk]=useOrbitBusy('Menyimpan pengaturan paket…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 async function muat(){const {data,error}=await db.from('gelombang_pmb').select('*').eq('konfigurasi_id',konfigurasi.id).order('mulai');if(error)throw Error(error.message);setData(data??[])}
 useEffect(()=>{void muat().catch(e=>setGalat(e.message))},[db,konfigurasi.id]);
 const sekarang=data.find(g=>g.aktif&&new Date(g.mulai)<=new Date()&&new Date()<new Date(g.selesai));
 return <div className="gelombang-admin"><div className="paket-admin-heading"><div><h2>Gelombang pendaftaran</h2><p>Waktu aktif mengikuti WIB. Isi potongan IPI Reguler per gelombang; contoh Khusus 40%, Gelombang 1 30%, Gelombang 2 20%, Gelombang 3 10%. Gelombang aktif tidak boleh bertumpang tindih.</p></div><button disabled={konfigurasi.status!=='rancangan'} onClick={()=>setForm({id:'',nama:'',mulai:new Date().toISOString(),selesai:new Date(Date.now()+30*86400000).toISOString(),aktif:true,potongan_ipi_persen:0})}>+ Gelombang</button></div>{galat&&<p className="v2-error">{galat}</p>}{pesan&&<p className="v2-success">{pesan}</p>}<p>Saat ini: <b>{sekarang?.nama??'Tidak ada gelombang aktif'}</b></p><div className="v2-scroll"><table><thead><tr><th>Gelombang</th><th>Mulai (WIB)</th><th>Selesai (WIB, tidak termasuk)</th><th>Potongan IPI</th><th>Status</th><th className="portal-aksi-ringkas">Aksi</th></tr></thead><tbody>{data.map(g=><tr key={g.id}><th>{g.nama}</th><td>{lokal(g.mulai).replace('T',' ')}</td><td>{lokal(g.selesai).replace('T',' ')}</td><td>{g.potongan_ipi_persen}%</td><td>{g.aktif?'Aktif':'Nonaktif'}</td><td>
  <MenuAksi label={'Aksi '+g.nama} items={[{
   label:(konfigurasi.status==='rancangan'?'Edit ':'Lihat ')+g.nama,icon:konfigurasi.status==='rancangan'?Pencil:Eye,
   disabled:sibuk,onSelect:()=>setForm(g),
  }]}/>
 </td></tr>)}</tbody></table></div>{form&&<div className="paket-editor gelombang-editor"><h3>{form.id?'Ubah gelombang':'Gelombang baru'}</h3><div className="v2-form"><label>Nama<input value={form.nama} disabled={konfigurasi.status!=='rancangan'} onChange={e=>setForm({...form,nama:e.target.value})}/></label><label>Mulai (WIB)<PemilihWaktu type="datetime-local" value={lokal(form.mulai)} disabled={konfigurasi.status!=='rancangan'} onChange={e=>setForm({...form,mulai:utc(e.target.value)})}/></label><label>Selesai (WIB)<PemilihWaktu type="datetime-local" value={lokal(form.selesai)} disabled={konfigurasi.status!=='rancangan'} onChange={e=>setForm({...form,selesai:utc(e.target.value)})}/></label><label>Potongan IPI Reguler (%)<input type="number" min="0" max="100" step="0.01" value={form.potongan_ipi_persen} disabled={konfigurasi.status!=='rancangan'} onChange={e=>setForm({...form,potongan_ipi_persen:Number(e.target.value)})}/></label><label className="v2-check"><input type="checkbox" checked={form.aktif} disabled={konfigurasi.status!=='rancangan'} onChange={e=>setForm({...form,aktif:e.target.checked})}/>Aktif</label></div><div className="v2-toolbar"><button className="v2-primary" disabled={sibuk||konfigurasi.status!=='rancangan'||form.nama.trim().length<3} onClick={async()=>{setSibuk(true);setGalat('');try{const {error}=await db.rpc('simpan_gelombang_pmb',{p_id:form.id||null,p_konfigurasi:konfigurasi.id,p_nama:form.nama,p_mulai:form.mulai,p_selesai:form.selesai,p_aktif:form.aktif,p_potongan_ipi_persen:form.potongan_ipi_persen});if(error)throw Error(error.message);setForm(null);await muat();toast('sukses','Pengaturan gelombang tersimpan.');setPesan('Gelombang tersimpan.')}catch(e){setGalat(e instanceof Error?e.message:String(e))}finally{setSibuk(false)}}}>Simpan gelombang</button><button type="button" disabled={sibuk} onClick={()=>setForm(null)}>Batal</button></div></div>}<TarifGelombang konfigurasi={konfigurasi} prodi={prodi} gelombang={data}/></div>
}

type Override={biaya_daftar:number|null;ipi:number|null;spp_tetap:number|null;tarif_sks:number|null;spp_bulanan:number|null};
const kosongTarif:Override={biaya_daftar:null,ipi:null,spp_tetap:null,tarif_sks:null,spp_bulanan:null};
function TarifGelombang({konfigurasi,prodi,gelombang}:{konfigurasi:{id:string;status:string};prodi:{kode:string;nama:string;jenjang:string}[];gelombang:Gelombang[]}){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]),[pilih,setPilih]=useState(''),[tarif,setTarif]=useState<Record<string,Override>>({}),[dasar,setDasar]=useState<Record<string,Override>>({}),[editTarif,setEditTarif]=useState<string|null>(null),[sibuk,setSibuk]=useOrbitBusy('Menyimpan pengaturan paket…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 useEffect(()=>{if(!pilih&&gelombang.length)setPilih(gelombang[0].id)},[gelombang,pilih]);
 useEffect(()=>{if(!pilih)return;let hidup=true;void Promise.all([db.from('tarif_gelombang_reguler').select('*').eq('gelombang_id',pilih),db.from('pengaturan_prodi').select('kode_prodi,biaya_daftar,ipi,spp_tetap,tarif_sks,spp_bulanan').eq('konfigurasi_id',konfigurasi.id)]).then(([t,d])=>{if(!hidup)return;if(t.error||d.error){setGalat(t.error?.message??d.error?.message??'Gagal memuat tarif');return}setTarif(Object.fromEntries((t.data??[]).map(x=>[x.kode_prodi,{biaya_daftar:x.biaya_daftar,ipi:x.ipi,spp_tetap:x.spp_tetap,tarif_sks:x.tarif_sks,spp_bulanan:x.spp_bulanan}])));setDasar(Object.fromEntries((d.data??[]).map(x=>[x.kode_prodi,x as Override])))});return()=>{hidup=false}},[db,konfigurasi.id,pilih]);
 if(!gelombang.length)return null;
 const fields=[['biaya_daftar','Biaya daftar'],['ipi','IPI'],['spp_tetap','SPP tetap'],['tarif_sks','Tarif/SKS'],['spp_bulanan','SPP bulanan']] as const;
 async function batalTarif(kode:string){const {data,error}=await db.from('tarif_gelombang_reguler').select('*').eq('gelombang_id',pilih).eq('kode_prodi',kode).maybeSingle();if(error){setGalat(error.message);return}setTarif(rows=>({...rows,[kode]:data?{biaya_daftar:data.biaya_daftar,ipi:data.ipi,spp_tetap:data.spp_tetap,tarif_sks:data.tarif_sks,spp_bulanan:data.spp_bulanan}:kosongTarif}));setEditTarif(null)}
 return <details className="paket-editor tarif-gelombang"><summary>Tarif khusus per gelombang</summary>
 <p>Gunakan untuk mengganti nominal tarif dasar prodi pada gelombang tertentu, misalnya Promo Merdeka. Berlaku untuk pilihan yang memakai Tarif Prodi; biaya paket tersendiri tetap diatur melalui Biaya paket dari Matriks.</p>
 <ol><li>Buka rancangan, pilih gelombang, lalu klik <strong>Edit</strong> pada prodi tujuan.</li><li>Isi hanya komponen yang berbeda dari tarif dasar. <strong>Kosong</strong> berarti mengikuti tarif dasar; <strong>0</strong> berarti gratis.</li><li>Klik <strong>Simpan</strong>, periksa melalui <strong>Pratinjau Biaya</strong>, lalu terbitkan rancangan agar berlaku bagi pendaftar baru.</li></ol>
 <p><strong>Contoh Promo Merdeka:</strong> biaya daftar normal Rp100.000 menjadi Rp75.000 pada gelombang promo. Isi Biaya daftar dengan 75.000 dan biarkan komponen lain kosong. Gelombang lain tetap memakai tarifnya sendiri.</p>
 <p>Jika promo hanya 10–17 Agustus, atur gelombang khusus mulai 10 Agustus pukul 00.00 sampai 18 Agustus pukul 00.00 WIB, tanpa bertumpang tindih dengan gelombang lain. Tarif ini berlaku sepanjang gelombang pilihan, bukan otomatis mengikuti hari kemerdekaan.</p>
 <p>IPI yang diisi menjadi dasar sebelum potongan gelombang. Contoh IPI Rp5.000.000 dengan potongan 20% menghasilkan Rp4.000.000. Jika hanya mengubah persentase potongan IPI, gunakan tabel gelombang di atas. Tagihan calon yang sudah terdaftar tidak otomatis berubah.</p>{galat&&<p className="v2-error">{galat}</p>}{pesan&&<p className="v2-success">{pesan}</p>}<label>Gelombang<select value={pilih} onChange={e=>{setPilih(e.target.value);setEditTarif(null)}}>{gelombang.map(g=><option key={g.id} value={g.id}>{g.nama}</option>)}</select></label><div className="v2-scroll"><table><thead><tr><th>Prodi</th>{fields.map(([,label])=><th key={label}>{label}</th>)}<th>Aksi</th></tr></thead><tbody>{prodi.map(p=>{const row=tarif[p.kode]??kosongTarif;const base=dasar[p.kode];return <tr key={p.kode}><th>{p.nama}</th>{fields.map(([key])=><td key={key}><InputRupiah label={`${p.kode} ${key} gelombang`} nilai={row[key]} kosong disabled={sibuk||konfigurasi.status!=='rancangan'||editTarif!==p.kode||p.jenjang==='S2'&&['ipi','spp_tetap','tarif_sks'].includes(key)} ubah={v=>setTarif({...tarif,[p.kode]:{...row,[key]:v}})}/><small>Dasar {rp(base?.[key]??0)}</small></td>)}<td>{editTarif===p.kode?<><button className="v2-primary" disabled={sibuk||konfigurasi.status!=='rancangan'} onClick={async()=>{setSibuk(true);setGalat('');try{const {error}=await db.rpc('simpan_tarif_gelombang_reguler',{p_gelombang:pilih,p_prodi:p.kode,p_tarif:row});if(error)throw Error(error.message);setEditTarif(null);toast('sukses','Tarif gelombang tersimpan.');setPesan(`Tarif ${p.nama} tersimpan.`)}catch(e){setGalat(e instanceof Error?e.message:String(e))}finally{setSibuk(false)}}}>Simpan</button><button disabled={sibuk} onClick={()=>void batalTarif(p.kode)}>Batal</button></>:<MenuAksi label={'Aksi tarif '+p.nama} items={[{
   label:'Edit tarif '+p.nama,icon:Pencil,disabled:sibuk||konfigurasi.status!=='rancangan'||!!editTarif,onSelect:()=>setEditTarif(p.kode),
  }]}/>}</td></tr>})}</tbody></table></div></details>
}

