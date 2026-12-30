'use client';
import {namaUnduhan} from '@/lib/nama-unduhan';
import {registrasiTerverifikasi} from '@/lib/pembayaran-pmb';
import {Eye, Plus, RefreshCw} from 'lucide-react';
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {useOrbitBusy} from '@/components/OrbitDot';
import {formatTanggalWaktuId} from '@/lib/format-tanggal-id';
import {labelKelasPmb} from '@/lib/kelas-pmb';
import {useToast} from './Toast';

type Calon={kip:boolean;jalurAkademik:'rpl'|'non_rpl'|null;id:string;nomor:string;nama:string;kode_prodi:string;paket_biaya_id:string|null;hasil_pembiayaan:string|null;rincian_biaya:{biaya_daftar?:number;individual?:unknown}|null};
type Terbit={pendaftaran_id:string;nim:string;id_drive:string|null;diaktivasi_pada:string|null;wa_nim_status:string;wa_nim_galat:string|null;status_nim:string;dilepas_pada:string|null;alasan_pelepasan:string|null};
const FILTER_KOSONG={cari:'',prodi:'',kelas:'',jalur:'',pembiayaan:''};

type Tagihan={divalidasi_pada?:string|null;urutan:number;id:string;pendaftaran_id:string;jenis:string;nominal:number;status:string;pembayar:string};

export function PenerbitanNim(){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]);
 const [calon,setCalon]=useState<Calon[]>([]),[terbit,setTerbit]=useState<Record<string,Terbit>>({}),[prodi,setProdi]=useState<Record<string,string>>({}),[jenjang,setJenjang]=useState<Record<string,string>>({}),[kelas,setKelas]=useState<Record<string,string>>({}),[admin,setAdmin]=useState(false);
 const [halaman,setHalaman]=useState(0),[tagihan,setTagihan]=useState<Tagihan[]>([]);
 const [filter,setFilter]=useState(FILTER_KOSONG);
 const [filterTerbuka,setFilterTerbuka]=useState(false),idFilter=useId();
 const filterAktif=[filter.cari.trim(),filter.prodi,filter.kelas,filter.jalur,filter.pembiayaan].filter(Boolean).length;
 const labelFilter=filterAktif?`Filter (${filterAktif})`:'Filter';
 function resetFilter(){
  setFilter(FILTER_KOSONG);
  setHalaman(0);
 }
 function ubahFilter(kunci:keyof typeof filter,nilai:string){
  setFilter(sebelum=>({...sebelum,[kunci]:nilai}));
  setHalaman(0);
 }
 const [memuatUlang,setMemuatUlang]=useState(false),[terakhirMuat,setTerakhirMuat]=useState<Date|null>(null),[galatMuat,setGalatMuat]=useState('');
 const hidup=useRef(true),urutanMuat=useRef(0),sedangMuat=useRef(false),tindakan=useRef(false);
 const [waktuValidasi,setWaktuValidasi]=useState<Record<string,string>>({});
 const [siap,setSiap]=useState(false),tujuanDibuka=useRef(false);
 const [waAktif,setWaAktif]=useState<boolean|null>(null);
 const panel=useRef<HTMLDialogElement>(null),permintaan=useRef(0);
 const pemicu=useRef<HTMLButtonElement|null>(null);
 const [pilih,setPilih]=useState(''),[saran,setSaran]=useState(''),[catatan,setCatatan]=useState(''),[konfirmasi,setKonfirmasi]=useState(false),[alasan,setAlasan]=useState(''),[konfirmasiLepas,setKonfirmasiLepas]=useState(false);
 const [sibuk,setSibuk]=useOrbitBusy('Memproses NIM…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 tindakan.current=sibuk;
 async function muat(){
  const giliran=++urutanMuat.current;sedangMuat.current=true;setMemuatUlang(true);
  try{
  const [{data:{user}},{data:p,error:ep},{data:n,error:en},{data:pr,error:epr},{data:pk,error:epk},{data:t,error:et},wa]=await Promise.all([
   db.auth.getUser(),db.from('pendaftaran').select('id,nomor,nama,kode_prodi,paket_biaya_id,hasil_pembiayaan,rincian_biaya,kip:data_kip_pendaftaran(pendaftaran_id),awal:data_awal_pendaftaran(jalur_masuk)').eq('status','diterima').is('mundur_pada',null).order('diterima_pada',{ascending:false}),
   db.from('penerbitan_nim_pmb').select('pendaftaran_id,nim,id_drive,diaktivasi_pada,wa_nim_status,wa_nim_galat,status_nim,dilepas_pada,alasan_pelepasan'),
   db.from('program_studi').select('kode,nama,jenjang'),db.from('paket_biaya_pmb').select('id,kelas'),
   db.from('tagihan').select('id,pendaftaran_id,jenis,urutan,nominal,status,pembayar,divalidasi_pada').eq('aktif',true).in('jenis',['pendaftaran','kuliah_pertama','ipi']),
   db.from('pengaturan_whatsapp_pmb').select('aktif').eq('id',1).abortSignal(AbortSignal.timeout(3000)).maybeSingle()]);
  if(ep||en||et||epr||epk)throw Error(ep?.message??en?.message??et?.message??epr?.message??epk?.message??'Data NIM belum dapat dibaca.');
  let adminBaru=false;if(user){const {data:a,error:ea}=await db.from('pengguna').select('peran').eq('id',user.id).maybeSingle();if(ea)throw ea;adminBaru=a?.peran==='admin'}
  if(!hidup.current||giliran!==urutanMuat.current)return;
  const catatanNim=Object.fromEntries(((n??[]) as Terbit[]).map(x=>[x.pendaftaran_id,x]));
  const tagihan=(t??[]) as Tagihan[];
  const layak=(p??[]).map((x):Calon=>{
   const awal=Array.isArray(x.awal)?x.awal[0]:x.awal;
   const jalur=awal?.jalur_masuk;
   return {...x,kip:x.hasil_pembiayaan!=='tidak_lolos'&&(Array.isArray(x.kip)?x.kip.length>0:!!x.kip),
    jalurAkademik:jalur==='rpl'||jalur==='non_rpl'?jalur:null};
  }).filter(x=>{
   const biaya=Number(x.rincian_biaya?.biaya_daftar??0);
   const daftar=tagihan.filter(b=>b.pendaftaran_id===x.id&&b.jenis==='pendaftaran'&&b.pembayar==='calon'&&b.nominal>0);
   const awal=tagihan.filter(b=>b.pendaftaran_id===x.id);
   return (biaya===0&&daftar.length===0||daftar.length>0&&daftar.every(b=>b.status==='lunas'))&&
    registrasiTerverifikasi(x,awal);
  });
  setSiap(true);setCalon(layak);setTagihan(tagihan);setTerbit(catatanNim);
  setWaAktif(wa.error?null:wa.data?.aktif??null);
  setProdi(Object.fromEntries((pr??[]).map(x=>[x.kode,`${x.nama} - ${x.jenjang}`])));
  setJenjang(Object.fromEntries((pr??[]).map(x=>[x.kode,x.jenjang])));
  setKelas(Object.fromEntries((pk??[]).map(x=>[x.id,x.kelas])));
  setAdmin(adminBaru);setTerakhirMuat(new Date());
  }finally{if(hidup.current&&giliran===urutanMuat.current){sedangMuat.current=false;setMemuatUlang(false)}}
 }
 async function perbarui(manual=false){
  const giliran=urutanMuat.current+1;
  try{
   await muat();
   if(!hidup.current||giliran!==urutanMuat.current)return;
   setGalatMuat('');
   if(manual)toast('sukses','Daftar NIM diperbarui.');
  }catch(e){
   if(!hidup.current||giliran!==urutanMuat.current)return;
   setGalatMuat((e instanceof Error?e.message:'Data belum dapat diperbarui.')+' Data sebelumnya tetap ditampilkan.');
   if(manual)toast('galat','Daftar NIM belum dapat diperbarui.');
  }
 }
 useEffect(()=>{
  hidup.current=true;void perbarui();
  const otomatis=()=>{if(document.visibilityState==='visible'&&!sedangMuat.current&&!tindakan.current)void perbarui()};
  const timer=window.setInterval(otomatis,30000);
  window.addEventListener('focus',otomatis);document.addEventListener('visibilitychange',otomatis);window.addEventListener('pmb:muat-halaman',otomatis);
  return()=>{hidup.current=false;urutanMuat.current++;sedangMuat.current=false;clearInterval(timer);window.removeEventListener('focus',otomatis);document.removeEventListener('visibilitychange',otomatis);window.removeEventListener('pmb:muat-halaman',otomatis)};
 },[db]);
 function kelasCalon(x:Calon){
  if(jenjang[x.kode_prodi]==='S2')return 'tanpa_kelas';
  return x.paket_biaya_id&&kelas[x.paket_biaya_id]==='karyawan'?'karyawan':'reguler';
 }
 const pencarian=filter.cari.trim().toLocaleLowerCase('id');
 const hasilFilter=calon.filter(x=>
  (x.nama.toLocaleLowerCase('id').includes(pencarian)||x.nomor.includes(pencarian))&&
  (!filter.prodi||x.kode_prodi===filter.prodi)&&
  (!filter.kelas||kelasCalon(x)===filter.kelas)&&
  (!filter.jalur||x.jalurAkademik===filter.jalur)&&
  (!filter.pembiayaan||(x.kip?'kip':'non_kip')===filter.pembiayaan));
 const jumlahHalaman=Math.max(1,Math.ceil(hasilFilter.length/10));
 const halamanAktif=Math.min(halaman,jumlahHalaman-1);
 const awal=halamanAktif*10;
 const baris=hasilFilter.slice(awal,awal+10);
 const idDiHalaman=baris.map(x=>x.id).join(',');
 const tagihanRegistrasi=useMemo(()=>{
  const ids=new Set(idDiHalaman.split(','));
  return tagihan.filter(t=>ids.has(t.pendaftaran_id)&&(t.jenis==='kuliah_pertama'||t.jenis==='ipi'&&t.urutan===1)&&t.pembayar==='calon'&&t.nominal>0&&t.status==='lunas');
 },[idDiHalaman,tagihan]);
 useEffect(()=>{
  setWaktuValidasi({});
  if(!tagihanRegistrasi.length)return;
  let aktif=true;
  void db.from('riwayat_verifikasi_pembayaran_pmb')
   .select('tagihan_id,dicatat_pada')
   .in('tagihan_id',tagihanRegistrasi.map(t=>t.id))
   .eq('status_sesudah','lunas')
   .order('urutan',{ascending:false}).then(({data,error})=>{
    if(!aktif)return;
    if(error){setGalat('Waktu validasi belum dapat dibaca.');return}
    const hasil:Record<string,string>={};
    for(const item of data??[])hasil[item.tagihan_id]??=item.dicatat_pada;
    setWaktuValidasi(hasil);
   });
  return()=>{aktif=false};
 },[db,tagihanRegistrasi]);
 function lunasKip(id:string){
  return calon.some(x=>x.id===id&&x.kip&&x.hasil_pembiayaan==='lolos')&&tagihan.some(t=>t.pendaftaran_id===id&&t.jenis==='kuliah_pertama'&&t.nominal===0&&t.pembayar==='program'&&t.status==='lunas');
 }
 function statusRegistrasi(id:string){
  if(lunasKip(id))return <strong className="nim-status">Lunas · KIP (Rp0)</strong>;
  const dibayar=tagihanRegistrasi.filter(t=>t.pendaftaran_id===id);
  const waktu=dibayar.map(t=>t.divalidasi_pada??waktuValidasi[t.id]);
  const lengkap=waktu.length>0&&waktu.every(Boolean);
  return <><strong className="nim-status">{dibayar.length?'Lunas':'Ditanggung'}</strong>
   {dibayar.length>0&&<small>{lengkap?formatTanggalWaktuId(waktu.sort().at(-1))+' WIB':'Waktu validasi tidak tercatat'}</small>}</>;
 }
 function tutupPanel(){
  permintaan.current++;
  setPilih('');
  pemicu.current?.focus();
 }
 async function token(){const {data:{session}}=await db.auth.getSession();if(!session)throw Error('Silakan masuk kembali.');return session.access_token}
 async function buka(id:string, tombol:HTMLButtonElement|null){
  pemicu.current=tombol;
  const giliran=++permintaan.current;
  setPilih(id);panel.current?.showModal();setSaran('');setGalat('');setPesan('');setCatatan('');setAlasan('');setKonfirmasi(false);setKonfirmasiLepas(false);
  if(terbit[id])return;
  try{const res=await fetch(`/api/nim?pendaftaran_id=${encodeURIComponent(id)}`,{method:'PUT',headers:{Authorization:`Bearer ${await token()}`}});const body=await res.json();if(!res.ok)throw Error(body.pesan??'Saran NIM belum tersedia.');if(giliran===permintaan.current)setSaran(body.nim)}catch(e){if(giliran===permintaan.current)setGalat(e instanceof Error?e.message:'Saran NIM belum tersedia.')}
 }
 useEffect(()=>{
  if(!siap||tujuanDibuka.current)return;
  const id=new URLSearchParams(window.location.search).get('pendaftaran_id');
  if(!id)return;tujuanDibuka.current=true;
  const indeks=calon.findIndex(x=>x.id===id);
  if(indeks<0){setGalat('Calon belum memenuhi semua syarat penerbitan NIM. Periksa biaya daftar dan tagihan registrasinya.');return}
  setHalaman(Math.floor(indeks/10));void buka(id,null);
 },[siap,calon]);
 async function terbitkan(ulangWa=false){if(!pilih)return;setSibuk(true);setGalat('');setPesan('');try{
  const res=await fetch('/api/nim',{method:'POST',headers:{Authorization:`Bearer ${await token()}`,'Content-Type':'application/json'},body:JSON.stringify({pendaftaran_id:pilih,catatan:catatan||'Melanjutkan pembuatan bukti NIM',konfirmasi_pembayaran:konfirmasi||!!terbit[pilih],kirim_wa:ulangWa})});
  const body=await res.json();if(!res.ok)throw Error(body.pesan??'NIM belum dapat diterbitkan.');await muat();window.dispatchEvent(new Event('pmb:aktivitas-petugas'));setPesan(`NIM ${body.nim} tercatat. ${body.pesan_wa??''}`);
  if(!ulangWa)toast('sukses','NIM tercatat dan bukti PDF tersedia.');
 }catch(e){setGalat(e instanceof Error?e.message:'Penerbitan gagal.')}finally{setSibuk(false)}}
 async function lepas(){if(!pilih)return;setSibuk(true);setGalat('');setPesan('');try{
  const res=await fetch('/api/nim/lepas',{method:'POST',headers:{Authorization:`Bearer ${await token()}`,'Content-Type':'application/json'},body:JSON.stringify({pendaftaran_id:pilih,alasan,konfirmasi:konfirmasiLepas})});
  const body=await res.json();if(!res.ok)throw Error(body.pesan??'NIM belum dapat dilepas.');await muat();setPesan(`NIM ${body.nim} dilepas. Nomor dapat dialokasikan kembali; bukti lama tidak sah.`);setKonfirmasiLepas(false);
  toast('sukses','NIM berhasil dilepas.');
 }catch(e){setGalat(e instanceof Error?e.message:'Pelepasan gagal.')}finally{setSibuk(false)}}
 async function unduh(){
  try{
   const res=await fetch(`/api/nim?pendaftaran_id=${encodeURIComponent(pilih)}`,{headers:{Authorization:`Bearer ${await token()}`}});
   if(!res.ok)throw Error('Bukti NIM belum dapat diunduh.');
   const url=URL.createObjectURL(await res.blob());
   const a=document.createElement('a');a.href=url;a.download=namaUnduhan(res,'Bukti Registrasi dan NIM.pdf');a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
   toast('sukses','Unduhan bukti NIM dimulai.');
  }catch(e){
   setGalat(e instanceof Error?e.message:'Bukti belum tersedia.');
   if(!panel.current?.open)toast('galat','Bukti NIM belum dapat diunduh.');
  }
 }
 const dipilih=calon.find(x=>x.id===pilih),hasil=terbit[pilih];
 function kartuNim(nomor:string,kandidat=false){
  if(!dipilih)return null;
  return <section className="nim-preview" aria-label={kandidat?'Periksa kandidat NIM':'Detail NIM diterbitkan'}>
   <span className="nim-preview-label">{kandidat?'Kandidat NIM · belum ditetapkan':'NIM sudah diterbitkan'}</span>
   <output className="nim-preview-number" aria-label={kandidat?'Kandidat NIM':'Nomor Induk Mahasiswa'}>{nomor}</output>
   <dl><div><dt>Nama</dt><dd>{dipilih.nama}</dd></div><div><dt>No. daftar</dt><dd>{dipilih.nomor}</dd></div><div><dt>Program studi</dt><dd>{prodi[dipilih.kode_prodi]??dipilih.kode_prodi}</dd></div><div><dt>Kelas</dt><dd>{labelKelasPmb(dipilih.paket_biaya_id?kelas[dipilih.paket_biaya_id]??'reguler':'reguler',jenjang[dipilih.kode_prodi])}</dd></div></dl>
   {kandidat?<p>Periksa angka NIM, nama, prodi, dan kelas sebelum menetapkan. Nomor akhir dihitung kembali saat disimpan untuk mencegah benturan.</p>:<p><strong>{hasil?.diaktivasi_pada?'NIM aktif':'Menunggu aktivasi calon'}</strong>{hasil?.diaktivasi_pada&&<><br/>Diaktivasi calon pada <time dateTime={hasil.diaktivasi_pada}>{formatTanggalWaktuId(hasil.diaktivasi_pada)} WIB</time></>}</p>}
  </section>;
 }

 return <main className="v2-main"><h1>Penerbitan NIM</h1><p>Calon muncul setelah diterima di PMB dan kewajiban pembayaran awal terpenuhi. Registrasi Rp0 untuk penerima KIP otomatis lunas. Sistem memilih nomor terendah yang tersedia; kelas pagi dan malam memakai urutan yang sama dalam prodi.</p>
 {galat&&!pilih&&<p className="v2-error" role="alert">{galat}</p>}{pesan&&!pilih&&<p className="v2-success" role="status">{pesan}</p>}
 {galatMuat&&<p className="v2-error" role="alert">{galatMuat}</p>}
 <section className="v2-panel"><div className="nim-list-heading"><div><h2>Calon diterima</h2><p className="nim-refresh-status" role="status">{terakhirMuat?<>Diperbarui <time dateTime={terakhirMuat.toISOString()}>{new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit',second:'2-digit'}).format(terakhirMuat)} WIB</time> · otomatis tiap 30 detik</>:'Memuat data NIM…'}</p></div><button type="button" disabled={memuatUlang||sibuk} onClick={()=>void perbarui(true)}><RefreshCw size={16} aria-hidden="true"/>{memuatUlang?'Memuat…':'Muat ulang'}</button></div>
 <div className="nim-filters" role="group" aria-label="Filter calon diterima">
  <label className="nim-filter-search">Cari nama / no. daftar<input type="search" value={filter.cari} onChange={e=>ubahFilter('cari',e.target.value)} placeholder="Nama atau nomor daftar"/></label>
  <div className="nim-filter-mobile">
   <button type="button" title={filterAktif?'Reset semua filter':undefined}
    aria-expanded={filterAktif?undefined:filterTerbuka} aria-controls={filterAktif?undefined:idFilter}
    onClick={filterAktif?resetFilter:()=>setFilterTerbuka(sebelum=>!sebelum)}>{labelFilter}</button>
  </div>
  <div className={`nim-filter-options${filterTerbuka?' is-expanded':''}`} id={idFilter}>
   <label>Program studi<select value={filter.prodi} onChange={e=>ubahFilter('prodi',e.target.value)}><option value="">Semua prodi</option>{Object.entries(prodi).sort((a,b)=>a[1].localeCompare(b[1],'id')).map(([kode,nama])=><option value={kode} key={kode}>{nama}</option>)}</select></label>
   <label>Kelas<select value={filter.kelas} onChange={e=>ubahFilter('kelas',e.target.value)}><option value="">Semua kelas</option><option value="reguler">Reguler (kuliah pagi)</option><option value="karyawan">Karyawan (kuliah malam)</option><option value="tanpa_kelas">Tanpa pembagian kelas</option></select></label>
   <label>Jalur akademik<select value={filter.jalur} onChange={e=>ubahFilter('jalur',e.target.value)}><option value="">Semua jalur</option><option value="rpl">RPL</option><option value="non_rpl">Non-RPL</option></select></label>
   <label>Pembiayaan<select value={filter.pembiayaan} onChange={e=>ubahFilter('pembiayaan',e.target.value)}><option value="">Semua pembiayaan</option><option value="kip">KIP</option><option value="non_kip">Bukan KIP</option></select></label>
  </div>
  <div className="nim-filter-desktop">
   <button type="button" title={filterAktif?'Reset semua filter':undefined} disabled={!filterAktif} onClick={resetFilter}>{labelFilter}</button>
  </div>
 </div><div className="v2-scroll"><table className="portal-responsive-table nim-list-table" role="table" aria-label="Calon diterima"><thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">No. daftar</th><th role="columnheader">Nama</th><th role="columnheader">Program studi</th><th role="columnheader">Kelas</th><th role="columnheader">Jalur</th><th role="columnheader">Status Regis</th><th role="columnheader">NIM</th><th role="columnheader">Aktivasi NIM</th><th role="columnheader" scope="col" className="nim-action-cell">Aksi</th></tr></thead><tbody role="rowgroup">
 {baris.map(x=>{const n=terbit[x.id];return <tr role="row" key={x.id}><td role="cell" data-label="No. daftar">{x.nomor}</td><td role="cell" data-label="Nama" className="portal-table-name">{x.nama}</td><td role="cell" data-label="Program studi">{prodi[x.kode_prodi]??x.kode_prodi}</td><td role="cell" data-label="Kelas">{labelKelasPmb(x.paket_biaya_id?kelas[x.paket_biaya_id]??'reguler':'reguler',jenjang[x.kode_prodi])}</td><td role="cell" data-label="Jalur" className="nim-jalur-cell">{x.jalurAkademik==='rpl'?'RPL':x.jalurAkademik==='non_rpl'?'Non-RPL':'—'} · {x.kip?'KIP':'Bukan KIP'}</td><td role="cell" data-label="Status registrasi">{statusRegistrasi(x.id)}</td><td role="cell" data-label="NIM">{n?n.status_nim==='dilepas'?`${n.nim} · dilepas`:n.nim:'Belum terbit'}</td><td role="cell" data-label="Aktivasi NIM">{n?.status_nim==='dilepas'?'Dilepas':n?.diaktivasi_pada?<><strong>Aktif</strong><small>{formatTanggalWaktuId(n.diaktivasi_pada)} WIB</small></>:n?.id_drive?'Menunggu aktivasi':'Belum terbit'}</td><td role="cell" data-label="Aksi" className="portal-table-action nim-action-cell"><button type="button" className="nim-icon-action" aria-label={n?'Lihat detail':'Berikan NIM'} title={n?'Lihat detail':'Berikan NIM'} aria-haspopup="dialog" onClick={event=>void buka(x.id,event.currentTarget)}>{n?<Eye size={18} aria-hidden="true"/>:<Plus size={18} aria-hidden="true"/>}</button></td></tr>})}
 </tbody></table></div>
 {hasilFilter.length>0&&<div role="navigation" className="nim-pagination" aria-label="Halaman calon diterima">
  <span aria-live="polite">{awal+1}–{Math.min(awal+10,hasilFilter.length)} dari {hasilFilter.length} calon · Halaman {halamanAktif+1} dari {jumlahHalaman}</span>
  <div><button type="button" disabled={halamanAktif===0} onClick={()=>setHalaman(halamanAktif-1)}>Sebelumnya</button><button type="button" disabled={halamanAktif+1>=jumlahHalaman} onClick={()=>setHalaman(halamanAktif+1)}>Berikutnya</button></div>
 </div>}{!hasilFilter.length&&<p role="status">{calon.length?'Tidak ada calon yang cocok dengan filter.':'Belum ada calon yang memenuhi syarat penerbitan NIM.'}</p>}</section>
 <dialog ref={panel} className="nim-detail-panel" aria-labelledby="nim-panel-title" onClose={tutupPanel} onCancel={event=>{if(sibuk)event.preventDefault()}}>
 <header className="nim-detail-header"><h2 id="nim-panel-title">{dipilih?.nama??'Detail penerbitan NIM'}</h2><button type="button" autoFocus disabled={sibuk} aria-label="Tutup detail" onClick={()=>panel.current?.close()}>Tutup</button></header>
 {galat&&pilih&&<p className="v2-error" role="alert">{galat}</p>}{pesan&&pilih&&<p className="v2-success" role="status">{pesan}</p>}
 {dipilih&&<section><p>{statusRegistrasi(dipilih.id)}</p>{hasil?.status_nim==='dilepas'&&<><p>No. daftar {dipilih.nomor}</p><p>{prodi[dipilih.kode_prodi]??dipilih.kode_prodi} · {labelKelasPmb(dipilih.paket_biaya_id?kelas[dipilih.paket_biaya_id]??'reguler':'reguler',jenjang[dipilih.kode_prodi])}</p></>}
 {hasil?.status_nim==='dilepas'?<p>NIM {hasil.nim} dilepas {hasil.dilepas_pada?formatTanggalWaktuId(hasil.dilepas_pada):''}. Alasan: {hasil.alasan_pelepasan}. Bukti lama tidak sah.</p>:
 hasil?<>{kartuNim(hasil.nim)}
 <p>Status WA: {({belum_dikirim:'Belum dikirim',mengirim:'Sedang diproses',diterima_meta:'Diterima Meta',gagal:'Gagal dikirim'} as Record<string,string>)[hasil.wa_nim_status]??hasil.wa_nim_status}{hasil.wa_nim_galat?` · ${hasil.wa_nim_galat}`:''}</p>
 <div className="penerbitan-nim-actions">{hasil.id_drive?<button type="button" onClick={()=>void unduh()}>Unduh bukti NIM</button>:<button type="button" className="v2-primary" disabled={sibuk} onClick={()=>void terbitkan()}>Lanjutkan pembuatan PDF</button>}{hasil.id_drive&&['belum_dikirim','gagal'].includes(hasil.wa_nim_status)&&<button type="button" disabled={sibuk||!waAktif} onClick={()=>void terbitkan(true)}>{waAktif?'Kirim ulang WA NIM':waAktif===false?'WA nonaktif':'Status WA belum tersedia'}</button>}</div>
 {admin&&<details className="nim-pengunduran" key={pilih}><summary>Pengunduran diri calon</summary><p role="note">Pelepasan bersifat permanen untuk pendaftaran ini. Nomor bisa diberikan kepada calon lain; PDF dan QR lama tidak sah. Periksa keputusan pengunduran diri dahulu.</p><div className="v2-form"><label>Alasan pelepasan NIM<textarea value={alasan} minLength={10} onChange={e=>setAlasan(e.target.value)} placeholder="Contoh: calon mengundurkan diri sesuai surat tanggal…"/></label><label className="v2-check"><input type="checkbox" checked={konfirmasiLepas} onChange={e=>setKonfirmasiLepas(e.target.checked)}/><span>Saya telah memeriksa pengunduran diri dan memahami NIM lama akan dibatalkan.</span></label><button type="button" className="v2-danger" disabled={sibuk||alasan.trim().length<10||!konfirmasiLepas} onClick={()=>void lepas()}>Lepaskan NIM</button></div></details>}</>:
 <div className="v2-form nim-penetapan">{kartuNim(saran||(galat?'Belum tersedia':'Memuat…'),true)}<label>Catatan pemeriksaan<textarea value={catatan} minLength={10} onChange={e=>setCatatan(e.target.value)} placeholder={lunasKip(dipilih.id)?'Catat hasil pemeriksaan penerimaan KIP':'Catat dasar pemeriksaan data dan pembayaran'}/></label><label className="v2-check"><input type="checkbox" checked={konfirmasi} onChange={e=>setKonfirmasi(e.target.checked)}/><span>{lunasKip(dipilih.id)?'Saya sudah memeriksa penerimaan PMB, prodi, dan penetapan KIP dengan registrasi Rp0.':'Saya sudah memeriksa keputusan penerimaan dan pembayaran kuliah pertama di sistem Keuangan UTDI.'}</span></label><button type="button" className="v2-primary" disabled={sibuk||!saran||catatan.trim().length<10||!konfirmasi} onClick={()=>void terbitkan()}>Tetapkan NIM dan simpan PDF</button></div>}
 </section>}</dialog></main>;
}
