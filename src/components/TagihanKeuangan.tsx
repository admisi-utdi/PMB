'use client';
import {PemilihWaktu} from '@/components/PemilihWaktu';
import {useRouter} from 'next/navigation';
import {ClipboardCheck,Copy,Undo2,X} from 'lucide-react';
import {sisaTagihan} from '@/lib/sisa-tagihan';
import {labelLunasKip,nominalVoucherKip,registrasiKipLunas} from '@/lib/pembayaran-pmb';
import {formatTanggalId,formatTanggalWaktuId,tanggalHariIniWib} from '@/lib/format-tanggal-id';
import {useOrbitBusy} from '@/components/OrbitDot';
import {useEffect,useMemo,useRef,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {formatNominal} from '@/lib/format-rupiah';
import {ConfirmDialog} from './ConfirmDialog';
import {MenuAksi} from './MenuAksi';
import {useToast} from './Toast';

type Baris={divalidasi_pada?:string|null;metode_pelunasan?:string|null;id:string;jenis:string;urutan:number;nominal:number;kredit_pengalihan?:number;jatuh_tempo:string;status:string;rincian:unknown;nomor_keuangan:string|null;pembayar:string;pendaftaran_id:string;pendaftaran:{nomor:string;nama:string;telepon:string;kode_prodi:string;status:string}|null};
type Audit={id:string;tagihan_id:string;tindakan:string;nomor_referensi_keuangan:string|null;tanggal_bayar:string|null;dicatat_pada?:string|null;catatan:string};
type Prodi={kode:string;nama:string;jenjang:string};
type Form={referensi:string;konfirmator:string;tanggal:string;catatan:string};
const namaJenis:Record<string,string>={pendaftaran:'Biaya daftar',kuliah_pertama:'Kuliah pertama',ipi:'IPI sekali',berkala:'SPP'};
const namaStatus:Record<string,string>={belum_bayar:'Belum bayar',menunggu:'Menunggu konfirmasi',lunas:'Lunas',kedaluwarsa:'Lewat jatuh tempo'};
const hariIni=tanggalHariIniWib;

function labelTagihan(t:Baris){
 const jenis=t.jenis==='kuliah_pertama'?'Biaya registrasi':namaJenis[t.jenis]??t.jenis;
 return [jenis+(t.jenis==='berkala'?' '+t.urutan:''),t.pendaftaran?.nomor,t.pendaftaran?.nama].filter(Boolean).join(' · ');
}

export function TagihanKeuangan({peran}:{peran:'admin'|'operator'}){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]),router=useRouter();
 const bukaDariDetail=useRef(false);
 const [baris,setBaris]=useState<Baris[]>([]),[audit,setAudit]=useState<Audit[]>([]),[prodi,setProdi]=useState<Prodi[]>([]);
 const [filter,setFilter]=useState('menunggu');
 const [pilih,setPilih]=useState(''),[form,setForm]=useState<Form>({referensi:'',konfirmator:'',tanggal:hariIni(),catatan:''});
 const [galatVerifikasi,setGalatVerifikasi]=useState('');
 const [konfirmasi,setKonfirmasi]=useState<Baris|null>(null),[koreksi,setKoreksi]=useState<Baris|null>(null),[alasan,setAlasan]=useState('');
 const [sibuk,setSibuk]=useOrbitBusy('Memproses tagihan…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 async function muat(){
  const target=new URLSearchParams(window.location.search).get('pendaftaran_id');
  const idValid=target&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target);
  const bacaTagihan=()=>db.from('tagihan').select('id,jenis,urutan,nominal,kredit_pengalihan,divalidasi_pada,metode_pelunasan,jatuh_tempo,status,rincian,nomor_keuangan,pembayar,pendaftaran_id,pendaftaran:pendaftaran_id(nomor,nama,telepon,kode_prodi,status)').order('jatuh_tempo',{ascending:false}).order('id');
  const query=bacaTagihan().limit(300);
  if(idValid)query.eq('pendaftaran_id',target);
  const [{data,error},{data:riwayat,error:galatAudit},{data:daftarProdi,error:galatProdi}]=await Promise.all([
   query,
   db.from('riwayat_verifikasi_pembayaran_pmb').select('id,tagihan_id,tindakan,nomor_referensi_keuangan,tanggal_bayar,dicatat_pada,catatan').order('urutan',{ascending:false}).limit(600),
   db.from('program_studi').select('kode,nama,jenjang')
  ]);
  if(error||galatAudit||galatProdi)throw Error(error?.message??galatAudit?.message??galatProdi?.message??'Tagihan belum dapat dimuat.');
  const hasil=(data??[]) as unknown as Baris[];
  // Tagihan reguler yang jatuh tempo lebih lambat tidak boleh menggeser
  // voucher lama dari rekap dan ekspor KIP.
  if(!idValid&&hasil.length===300){
   const ada=new Set(hasil.map(t=>t.id));
   for(let awal=0; ;awal+=300){
    const {data:kip,error:galatKip}=await bacaTagihan().eq('jenis','kuliah_pertama').eq('pembayar','program')
      .eq('nominal',0).eq('status','lunas').range(awal,awal+299);
    if(galatKip)throw Error('Rekap pembiayaan KIP Kuliah belum dapat dimuat. Coba muat ulang.');
    const tambahan=(kip??[]) as unknown as Baris[];
    for(const t of tambahan)if(!ada.has(t.id)&&registrasiKipLunas(t)){ada.add(t.id);hasil.push(t)}
    if(tambahan.length<300)break;
   }
  }
  setBaris(hasil);setAudit((riwayat??[]) as Audit[]);setProdi((daftarProdi??[]) as Prodi[]);
  if(idValid&&!bukaDariDetail.current){
   bukaDariDetail.current=true;
   const biayaDaftar=hasil.find(t=>t.jenis==='pendaftaran'&&t.status!=='lunas'&&t.nominal>0&&t.pembayar==='calon');
   if(biayaDaftar)mulai(biayaDaftar);
   else setPesan(hasil.some(t=>t.jenis==='pendaftaran'&&t.status==='lunas')?'Biaya daftar sudah tercatat lunas. Kembali ke detail pendaftaran untuk melanjutkan pemeriksaan.':'Tagihan biaya daftar calon ini belum tersedia.');
  }
 }
 useEffect(()=>{const baca=()=>void muat().catch(e=>setGalat(e.message));baca();window.addEventListener('pmb:muat-halaman',baca);return()=>window.removeEventListener('pmb:muat-halaman',baca)},[db]);
 useEffect(()=>{
  if(!pilih)return;
  const panel=document.getElementById('form-verifikasi-manual');
  panel?.focus({preventScroll:true});
  panel?.scrollIntoView({block:'start'});
 },[pilih]);
 const relevan=baris.filter(t=>t.jenis==='pendaftaran'||t.jenis==='ipi'||t.pendaftaran?.status==='diterima'||registrasiKipLunas(t));
 const terlihat=relevan.filter(t=>filter==='semua'||(filter==='lunas'||filter==='kip')&&registrasiKipLunas(t)||t.nominal>0&&(filter==='belum'&&!t.nomor_keuangan||filter==='tercatat'&&!!t.nomor_keuangan||filter==='menunggu'&&t.status!=='lunas'||filter==='lunas'&&t.status==='lunas'));
 const kelompok=new Map<string,Baris[]>();
 const calonTerpilih=new Set(terlihat.map(t=>t.pendaftaran_id));
 for(const tagihan of relevan.filter(t=>calonTerpilih.has(t.pendaftaran_id))){const isi=kelompok.get(tagihan.pendaftaran_id)??[];isi.push(tagihan);kelompok.set(tagihan.pendaftaran_id,isi)}
 const prodiNama=new Map(prodi.map(p=>[p.kode,`${p.jenjang} ${p.nama}`]));
 const targetDetail=typeof window==='undefined'?null:new URLSearchParams(window.location.search).get('pendaftaran_id');
 const calonDetail=targetDetail?baris.find(t=>t.pendaftaran_id===targetDetail)?.pendaftaran:null;
 function tampilkanVerifikasi(t:Baris){
  return <div className="tagihan-verifikasi tagihan-verifikasi-ringkas" id="form-verifikasi-manual" role="region" aria-labelledby="judul-verifikasi-manual" tabIndex={-1}>
   <div className="tagihan-verifikasi-heading"><div><h2 id="judul-verifikasi-manual">Verifikasi {t.jenis==='kuliah_pertama'?'biaya registrasi':namaJenis[t.jenis]?.toLocaleLowerCase('id-ID')??t.jenis} · {t.pendaftaran?.nomor}</h2><p>{t.pendaftaran?.nama} · {prodiNama.get(t.pendaftaran?.kode_prodi??'')??t.pendaftaran?.kode_prodi} · Rp{formatNominal(sisaTagihan(t))}</p></div><small>Isi setelah Keuangan UTDI mengonfirmasi pembayaran.</small></div>
   {galatVerifikasi&&<p className="v2-error" role="alert">{galatVerifikasi}</p>}
   <div className="tagihan-verifikasi-grid">
    <label>Referensi dari Keuangan *<input value={form.referensi} maxLength={100} onChange={e=>setForm({...form,referensi:e.target.value})} placeholder="Nomor transaksi atau konfirmasi"/></label>
    <label>Nama petugas Keuangan yang mengonfirmasi *<input value={form.konfirmator} maxLength={120} onChange={e=>setForm({...form,konfirmator:e.target.value})}/></label>
    <label>Tanggal pembayaran (WIB) *<PemilihWaktu type="date" max={hariIni()} value={form.tanggal} onChange={e=>setForm({...form,tanggal:e.target.value})}/></label>
    <label className="tagihan-verifikasi-alasan">Alasan pembayaran dinyatakan sah *<textarea rows={2} value={form.catatan} maxLength={1000} minLength={10} onChange={e=>setForm({...form,catatan:e.target.value})} aria-describedby="petunjuk-alasan-verifikasi" placeholder="Contoh: Transfer dikonfirmasi Keuangan melalui mutasi rekening."/><small id="petunjuk-alasan-verifikasi">Minimal 10 karakter.</small></label>
   </div>
   <div className="v2-toolbar"><button className="v2-primary" disabled={sibuk||form.catatan.trim().length<10} onClick={()=>mintaKonfirmasi(t)}>{t.jenis==='kuliah_pertama'?'Tandai registrasi lunas':`Tandai ${(namaJenis[t.jenis]??t.jenis).toLocaleLowerCase('id-ID')} lunas`}</button><button disabled={sibuk} onClick={tutupVerifikasi}>Batal</button></div>
  </div>
 }
 function tampilkanTagihan(t:Baris){
  const a=terakhir.get(t.id);
  if(registrasiKipLunas(t)){
   const nominal=nominalVoucherKip(t);
   return <div className="tagihan-info" key={t.id}>
    <b>{labelLunasKip}</b>
    {nominal===null&&<small>Nominal tarif normal belum tercatat.</small>}
    <dl className="tagihan-kip-rincian">
     {nominal!==null&&<>
      <div><dt>Biaya registrasi</dt><dd>Rp{formatNominal(nominal)}</dd></div>
      <div><dt>Ditanggung KIP Kuliah</dt><dd>Rp{formatNominal(nominal)}</dd></div>
     </>}
     <div><dt>Kewajiban calon</dt><dd><strong>Rp0</strong></dd></div>
    </dl>
    {t.divalidasi_pada&&<small>Penetapan Admin · {formatTanggalWaktuId(t.divalidasi_pada)} WIB</small>}
   </div>;
  }
  const label=labelTagihan(t),terbuka=pilih===t.id;
  const bolehVerifikasi=t.status!=='lunas'&&t.nominal>0&&t.pembayar==='calon';
  const bolehKoreksi=peran==='admin'&&t.status==='lunas'&&a?.tindakan==='verifikasi_manual';
  return <div className="tagihan-item" key={t.id}><div className="tagihan-info">
   {!['pendaftaran','kuliah_pertama'].includes(t.jenis)&&<strong>{namaJenis[t.jenis]??t.jenis}{t.jenis==='berkala'?' '+t.urutan:''}</strong>}
   <b className="tagihan-nominal">Rp{formatNominal(t.nominal)}</b>{!!t.kredit_pengalihan&&<small>Pengalihan Rp{formatNominal(t.kredit_pengalihan)} · Sisa bayar Rp{formatNominal(sisaTagihan(t))}</small>}
   {t.nominal>0&&<span>Jatuh tempo {formatTanggalId(t.jatuh_tempo)}</span>}
   <span>{t.nominal===0?'Tidak ditagihkan':namaStatus[t.status]??t.status}{t.pembayar!=='calon'?' · '+t.pembayar:''}</span>
   {t.nomor_keuangan&&<small>VA / referensi: {t.nomor_keuangan}</small>}
   {t.status==='lunas'&&t.nominal>0&&<small className="tagihan-lunas-detail">Metode: <strong>{t.metode_pelunasan==='manual'||a?.tindakan==='verifikasi_manual'?'Manual':t.metode_pelunasan==='va'?'VA':t.metode_pelunasan==='pengalihan'?'Pengalihan pembayaran':'Belum tercatat'}</strong><br/>Validasi lunas: {t.divalidasi_pada||a?.dicatat_pada?<time dateTime={t.divalidasi_pada??a?.dicatat_pada??''}>{formatTanggalWaktuId(t.divalidasi_pada??a?.dicatat_pada)} WIB</time>:'Waktu belum tercatat'}</small>}
   {t.status==='lunas'&&a?.tindakan==='verifikasi_manual'&&<details className="tagihan-catatan"><summary>Detail konfirmasi</summary><small>Tanggal bayar: {formatTanggalId(a.tanggal_bayar)} · Ref. {a.nomor_referensi_keuangan}<br/>Alasan: {a.catatan}</small></details>}
   </div>
   <div id={`verifikasi-${t.id}`}>
    <MenuAksi label={'Aksi '+label} items={[
     bolehVerifikasi&&{
      label:terbuka?'Tutup verifikasi':'Verifikasi manual',icon:terbuka?X:ClipboardCheck,
      expanded:terbuka,disabled:sibuk,onSelect:()=>terbuka?tutupVerifikasi():mulai(t),
     },
     {label:'Salin JSON',icon:Copy,ariaLabel:bolehVerifikasi||bolehKoreksi?undefined:'Salin JSON · '+label,onSelect:()=>void salin(t)},
     bolehKoreksi&&{
      label:'Koreksi verifikasi',icon:Undo2,danger:true,disabled:sibuk,onSelect:()=>{setKoreksi(t);setAlasan('')},
     },
    ]}/>
   </div>
  </div>
 }

 const terakhir=new Map<string,Audit>();for(const item of audit)if(!terakhir.has(item.tagihan_id))terakhir.set(item.tagihan_id,item);
 const keluaran=(t:Baris)=>({id_tagihan_pmb:t.id,nomor_pendaftaran:t.pendaftaran?.nomor,nomor_keuangan:t.nomor_keuangan,jenis:t.jenis,urutan:t.urutan,pembayar:t.pembayar,nominal:t.nominal,kredit_pengalihan:t.kredit_pengalihan??0,sisa_bayar:sisaTagihan(t),jatuh_tempo:t.jatuh_tempo,status:t.status,rincian:t.rincian,calon:{nama:t.pendaftaran?.nama,telepon:t.pendaftaran?.telepon,prodi:t.pendaftaran?.kode_prodi}});
 async function salin(t:Baris){
  try{
   await navigator.clipboard.writeText(JSON.stringify(keluaran(t),null,2));
   toast('sukses','Data tagihan disalin.');
  }catch{toast('galat','Browser tidak mengizinkan salin otomatis.')}
 }
 function unduh(){
  const rows=[['id_tagihan_pmb','nomor_pendaftaran','nama','prodi','jenis','urutan','pembayar','nominal','jatuh_tempo','nomor_keuangan','status','metode_pelunasan','nominal_voucher_kip','divalidasi_pada'],
   ...terlihat.map(t=>[t.id,t.pendaftaran?.nomor??'',t.pendaftaran?.nama??'',t.pendaftaran?.kode_prodi??'',t.jenis,String(t.urutan),t.pembayar,String(t.nominal),t.jatuh_tempo,t.nomor_keuangan??'',t.status,t.metode_pelunasan??'',nominalVoucherKip(t)??'',t.divalidasi_pada??''])];
  const csv='\ufeff'+rows.map(r=>r.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='tagihan-pmb-keuangan.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  toast('sukses','Unduhan CSV tagihan dimulai.');
 }
 function mulai(t:Baris){setPilih(t.id);setForm({referensi:'',konfirmator:'',tanggal:hariIni(),catatan:''});setGalatVerifikasi('')}
 function tutupVerifikasi(){
  document.getElementById(`verifikasi-${pilih}`)?.querySelector('button')?.focus();
  setPilih('');
  setGalatVerifikasi('');
 }
 function mintaKonfirmasi(t:Baris){if(form.referensi.trim().length<4||form.konfirmator.trim().length<3||!form.tanggal||form.catatan.trim().length<10){setGalatVerifikasi('Isi referensi, nama petugas Keuangan, tanggal pembayaran, dan alasan pengesahan minimal 10 karakter.');return}if(form.tanggal>hariIni()){setGalatVerifikasi('Tanggal pembayaran tidak boleh melewati hari ini (WIB).');return}setGalatVerifikasi('');setKonfirmasi(t)}
 async function verifikasi(){
  if(!konfirmasi)return;
  setSibuk(true);setGalatVerifikasi('');
  let tersimpan=false;
  try{
   const {error}=await db.rpc('verifikasi_pembayaran_manual_pmb',{p_tagihan:konfirmasi.id,p_referensi:form.referensi.trim(),p_konfirmator:form.konfirmator.trim(),p_tanggal_bayar:form.tanggal,p_nominal:sisaTagihan(konfirmasi),p_catatan:form.catatan.trim()});
   if(error)throw Error(error.message);
   tersimpan=true;
   window.dispatchEvent(new Event('pmb:aktivitas-petugas'));
   if(konfirmasi.jenis==='kuliah_pertama'||konfirmasi.jenis==='ipi'&&konfirmasi.urutan===1){
    toast('sukses','Pembayaran registrasi tercatat lunas.');
    router.push(`/${peran}/nim?pendaftaran_id=${encodeURIComponent(konfirmasi.pendaftaran_id)}`);
    return;
   }
   await muat();setPilih('');
   setPesan(konfirmasi.jenis==='pendaftaran'?'Biaya daftar lunas. Kembali ke detail calon untuk memulai pemeriksaan Admisi.':'Pembayaran tercatat lunas berdasarkan konfirmasi Keuangan.');
   toast('sukses','Pembayaran berhasil diverifikasi.');
  }catch(e){
   setGalatVerifikasi(e instanceof Error?e.message:String(e));
   if(tersimpan)toast('info','Pembayaran tercatat lunas. Muat ulang untuk melihat statusnya.');
   else toast('galat','Pembayaran belum dapat diverifikasi. Periksa pesan pada formulir.');
  }finally{setSibuk(false);setKonfirmasi(null)}
 }
 async function batalkan(){
  if(!koreksi)return;
  setSibuk(true);setGalat('');
  let dibatalkan=false;
  try{
   const {error}=await db.rpc('batalkan_verifikasi_pembayaran_manual_pmb',{p_tagihan:koreksi.id,p_alasan:alasan.trim()});
   if(error)throw Error(error.message);
   dibatalkan=true;
   await muat();setPesan('Verifikasi manual dibatalkan. Riwayat koreksi tersimpan.');
   toast('sukses','Koreksi pembayaran berhasil disimpan.');
  }catch(e){
   setGalat(e instanceof Error?e.message:String(e));
   if(dibatalkan)toast('info','Verifikasi manual dibatalkan. Muat ulang untuk melihat statusnya.');
   else toast('galat','Verifikasi manual belum dapat dibatalkan. Periksa pesan di halaman ini.');
  }finally{setSibuk(false);setKoreksi(null);setAlasan('')}
 }
 return <main className="v2-main"><div className="paket-admin-heading"><div><h1>Tagihan dan verifikasi Keuangan</h1><p>VA tetap dikelola Keuangan UTDI. Selama pemberitahuan VA belum terhubung, admin dan operator mencatat konfirmasi Keuangan secara manual.</p></div><button onClick={unduh} disabled={!terlihat.length}>Unduh CSV</button></div>
 {calonDetail&&<p className="v2-note">Biaya pendaftaran <b>{calonDetail.nama}</b> · No. {calonDetail.nomor}. <a href={`${peran==='admin'?'/admin/pendaftaran':'/operator/pendaftaran'}?cari=${encodeURIComponent(calonDetail.nomor)}&detail=${encodeURIComponent(targetDetail??'')}`}>Kembali ke detail calon</a></p>}
 {galat&&<div className="v2-error" role="alert">{galat}</div>}{pesan&&<div className="v2-success" role="status">{pesan}</div>}
 <section className="v2-panel"><div className="v2-toolbar"><label>Tampilkan<select value={filter} onChange={e=>{setFilter(e.target.value);setPilih('')}}><option value="belum">Belum punya nomor Keuangan</option><option value="tercatat">Nomor Keuangan tercatat</option><option value="menunggu">Belum lunas</option><option value="lunas">Lunas</option><option value="kip">{labelLunasKip}</option><option value="semua">Semua tagihan</option></select></label><span>{kelompok.size} calon · {terlihat.length} tagihan sesuai filter</span></div>
 <div className="v2-scroll"><table className="tagihan-grup">
  <thead><tr><th scope="col">Calon / nomor daftar</th><th scope="col">Biaya daftar</th><th scope="col">Biaya registrasi</th></tr></thead>
  {[...kelompok].map(([id,tagihanCalon])=>{
   const calon=tagihanCalon[0].pendaftaran;
   const daftar=tagihanCalon.filter(t=>t.jenis==='pendaftaran');
   const registrasi=tagihanCalon.filter(t=>t.jenis!=='pendaftaran');
   const aktif=tagihanCalon.find(t=>t.id===pilih&&t.status!=='lunas');
   return <tbody className="tagihan-calon" key={id}>
    <tr>
     <th scope="row"><strong>{calon?.nama??'Nama belum tersedia'}</strong><small>No. {calon?.nomor??'—'}</small><small>{prodiNama.get(calon?.kode_prodi??'')??calon?.kode_prodi??'—'}</small></th>
     <td data-label="Biaya daftar">{daftar.length?daftar.map(tampilkanTagihan):<span className="tagihan-kosong">{registrasi.some(registrasiKipLunas)?'Tidak Ditagih':'Belum ditagihkan'}</span>}</td>
     <td data-label="Biaya registrasi">{registrasi.length?registrasi.map(tampilkanTagihan):<span className="tagihan-kosong">Belum ditagihkan</span>}</td>
    </tr>
    {aktif&&<tr className="tagihan-verifikasi-row"><td colSpan={3}>{tampilkanVerifikasi(aktif)}</td></tr>}
   </tbody>;
  })}
 </table></div>
 {!terlihat.length&&<p>Tidak ada tagihan pada filter ini.</p>}
 </section>
 {koreksi&&<ConfirmDialog open danger title="Batalkan verifikasi manual?"
  description="Status tagihan akan kembali seperti sebelum verifikasi. Alasan koreksi disimpan dalam riwayat."
  confirmLabel="Ya, batalkan verifikasi" confirmDisabled={alasan.trim().length<10} busy={sibuk}
  onConfirm={()=>void batalkan()} onCancel={()=>setKoreksi(null)}>
  <p><strong>{labelTagihan(koreksi)}</strong> · Rp{formatNominal(koreksi.nominal)}</p>
  <label>Alasan koreksi verifikasi manual *
   <textarea required minLength={10} maxLength={1000} rows={3} disabled={sibuk} value={alasan}
    onChange={e=>setAlasan(e.target.value)} placeholder="Minimal 10 karakter"/>
  </label>
 </ConfirmDialog>}
 <ConfirmDialog open={!!konfirmasi} title={konfirmasi?.jenis==='pendaftaran'?'Verifikasi biaya pendaftaran?':`Verifikasi pembayaran ${konfirmasi?.jenis==='kuliah_pertama'?'registrasi':(namaJenis[konfirmasi?.jenis??'']??'').toLocaleLowerCase('id-ID')}?`} description={konfirmasi?`Keuangan mengonfirmasi Rp${formatNominal(sisaTagihan(konfirmasi))} dengan referensi ${form.referensi.trim()}. Pencatatan ini membuka tahap berikutnya sesuai jenis tagihan.`:''} confirmLabel="Ya, tandai lunas" busy={sibuk} onCancel={()=>setKonfirmasi(null)} onConfirm={()=>void verifikasi()}/>
 </main>;
}

