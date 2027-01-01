'use client';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {formatTanggalWaktuId} from '@/lib/format-tanggal-id';
import {labelLunasKip} from '@/lib/pembayaran-pmb';
import {jumlahSlotAuditNim,slotAuditNim,cocokFilterAuditNim,type FilterAuditNim,type RekamAuditNim,type PembayaranAuditNim} from '@/lib/audit-nim';
import styles from './AuditNim.module.css';
type Prodi={kode:string;nama:string;jenjang:string};
type Periode={tahun_akademik_mulai:number;status:string};
type Snapshot={prefix:string;rekam:RekamAuditNim[];tahun:number;kode:string;waktu:Date};
const filterKosong:FilterAuditNim={urutan:'',nim:'',nama:'',nomor:'',kelas:'',status:''};
const label={terpakai:'Terpakai',kosong:'Kosong',dicadangkan:'Dicadangkan · koreksi',benturan:'Periksa benturan'};
function validAudit(s:Snapshot){return s.rekam.filter(r=>r.nim.startsWith(s.prefix)&&/^[0-9]{9}$/.test(r.nim)&&Number(r.nim.slice(-3))>0)}
function waktuRiwayat(value:string|null|undefined){return value?`${formatTanggalWaktuId(value)} WIB`:'Belum tercatat'}
function waktuBayar(bayar:PembayaranAuditNim|null|undefined){
 if(!bayar)return 'Belum ditagihkan';
 if(bayar.metode==='voucher_kip'&&bayar.status==='lunas')return `${labelLunasKip} · ${waktuRiwayat(bayar.divalidasi_pada)}`;
 if(Number(bayar.nominal)===0)return 'Tidak dikenakan biaya';
 if(bayar.status!=='lunas')return 'Belum lunas';
 const metode=({manual:'Manual',va:'VA',pengalihan:'Pengalihan'} as Record<string,string>)[bayar.metode??''];
 return `${bayar.divalidasi_pada?waktuRiwayat(bayar.divalidasi_pada):'Lunas · waktu validasi belum tercatat'}${metode?` · ${metode}`:''}`;
}
function RiwayatAudit({rekam,utama}:{rekam:RekamAuditNim[];utama:RekamAuditNim[]}){
 const pemilik=[...new Map(rekam.map(r=>[r.pendaftaran_id,r])).values()];
 return <details className={styles.history}><summary>Riwayat</summary>{pemilik.map(r=>{
  const sebelumnya=!utama.some(u=>u.pendaftaran_id===r.pendaftaran_id);
  return <div key={r.pendaftaran_id} className={styles.historyOwner}>
   {(pemilik.length>1||sebelumnya)&&<b>{sebelumnya?'Pemakaian sebelumnya':'Pemakaian saat ini'} · {r.nama} · No. {r.nomor_daftar}</b>}
   <dl><div><dt>Daftar</dt><dd>{waktuRiwayat(r.dikirim_pada)}</dd></div>
    <div><dt>Validasi biaya daftar</dt><dd>{waktuBayar(r.pembayaran_pendaftaran)}</dd></div>
    <div><dt>Validasi registrasi</dt><dd>{waktuBayar(r.pembayaran_registrasi)}</dd></div>
   </dl>
   {!!r.pindah_prodi?.length&&<><b>Pindah prodi</b><ul>{r.pindah_prodi.map((p,i)=><li key={i}>{p.dari} → {p.ke}<small>{waktuRiwayat(p.dicatat_pada)}</small></li>)}</ul></>}
  </div>;
 })}</details>;
}
export function AuditNim(){
 const db=useMemo(()=>createPmbClient(),[]);
 const [prodi,setProdi]=useState<Prodi[]>([]),[periode,setPeriode]=useState<Periode[]>([]),[tahun,setTahun]=useState(0),[kode,setKode]=useState('');
 const [filter,setFilter]=useState<FilterAuditNim>(filterKosong);
 const filterAktif=Object.values(filter).filter(v=>v.trim()).length;
 function ubahFilter(key:keyof FilterAuditNim,value:string){setFilter(before=>({...before,[key]:value}));setHalaman(0)}
 const [snapshots,setSnapshots]=useState<Record<string,Snapshot>>({}),[halaman,setHalaman]=useState(0),[galat,setGalat]=useState(''),[versi,setVersi]=useState(0);
 useEffect(()=>{let hidup=true;void Promise.all([db.from('program_studi').select('kode,nama,jenjang').order('jenjang').order('nama'),db.from('konfigurasi_pmb').select('tahun_akademik_mulai,status').order('tahun_akademik_mulai',{ascending:false})]).then(([p,k])=>{if(!hidup)return;if(p.error||k.error){setGalat('Pilihan prodi dan tahun belum dapat dimuat.');return}const ps=(p.data??[]) as Prodi[],ks=(k.data??[]) as Periode[];setProdi(ps);setPeriode(ks);setKode(before=>ps.some(p=>p.kode===before)?before:ps[0]?.kode??'');setTahun(before=>ks.some(k=>k.tahun_akademik_mulai===before)?before:ks.find(x=>x.status==='terbit')?.tahun_akademik_mulai??ks[0]?.tahun_akademik_mulai??0)});return()=>{hidup=false}},[db]);
 const [sedangMemuat,setSedangMemuat]=useState(false);
 useEffect(()=>{
  if(!prodi.length||!tahun)return;
  let hidup=true;
  setSedangMemuat(true);setGalat('');
  void Promise.allSettled(prodi.map(async p=>{
   const {data,error}=await db.rpc('audit_urutan_nim_pmb',{p_tahun:tahun,p_prodi:p.kode});
   if(error||!data)throw Error(p.nama);
   return {...data,tahun,kode:p.kode,waktu:new Date()} as Snapshot;
  })).then(results=>{
   if(!hidup)return;
   const baru:Record<string,Snapshot>={};
   for(const r of results)if(r.status==='fulfilled')baru[r.value.kode]=r.value;
   setSnapshots(lama=>({...lama,...baru}));setSedangMemuat(false);
   if(results.some(r=>r.status==='rejected'))setGalat('Sebagian data prodi gagal dimuat. Silakan muat ulang.');
  });
  return ()=>{hidup=false};
 },[db,prodi,tahun,versi]);
 const snapshot=snapshots[kode],muat=sedangMemuat;
 const cocok=snapshot?.kode===kode&&snapshot.tahun===tahun;
 const rekam=cocok?snapshot.rekam:[];
 const valid=cocok?validAudit(snapshot):[];
 const anomali=rekam.filter(r=>!valid.includes(r));
 const kapasitas=jumlahSlotAuditNim(valid),slot=Array.from({length:kapasitas},(_,i)=>slotAuditNim(i+1,valid));
 const hitungan=useMemo(()=>Object.fromEntries(Object.values(snapshots).filter(s=>s.tahun===tahun).map(s=>{
  const valid=validAudit(s);
  const urut=new Set(valid.map(r=>Number(r.nim.slice(-3))));
  return [s.kode,[...urut].filter(n=>slotAuditNim(n,valid).status==='terpakai').length];
 })),[snapshots,tahun]);
 const dipilih=prodi.find(p=>p.kode===kode);
 const terlihat=slot.filter(s=>cocokFilterAuditNim(s,filter,dipilih?.jenjang??''));
 const jumlahHalaman=Math.max(1,Math.ceil(terlihat.length/20)),halamanAktif=Math.min(halaman,jumlahHalaman-1),awal=halamanAktif*20;
 const daftarTahun=[...new Set(periode.map(p=>p.tahun_akademik_mulai))];
 function pilihProdi(next:string){setKode(next);setHalaman(0)}
 function kelas(nim:string){return dipilih?.jenjang==='S2'?'Tanpa pembagian kelas':nim[5]==='1'?'Karyawan (malam)':nim[5]==='0'?'Pagi':'Kode kelas perlu diperiksa'}
 return <main className={`v2-main ${styles.audit}`}><h1>Audit NIM</h1><p>Peta urutan NIM per prodi dan tahun akademik. Halaman ini hanya membaca data.</p>
 <section className="v2-panel"><div className={styles.toolbar}><label>Tahun akademik<select value={tahun||''} onChange={e=>{setTahun(Number(e.target.value));setHalaman(0)}}>{daftarTahun.map(y=><option key={y} value={y}>{y}/{y+1}</option>)}</select></label><button type="button" disabled={muat} onClick={()=>setVersi(v=>v+1)}>{muat?'Memuat…':'Muat ulang'}</button></div>
 <div className={styles.tabs} role="tablist" aria-label="Program studi audit NIM">{prodi.map((p,i)=><button key={p.kode} id={`audit-tab-${p.kode}`} type="button" role="tab" aria-label={p.jenjang+" "+p.nama} aria-describedby={`jumlah-nim-${p.kode}`} aria-selected={kode===p.kode} aria-controls="audit-panel" tabIndex={kode===p.kode?0:-1} onClick={()=>pilihProdi(p.kode)} onKeyDown={e=>{const posisi=e.key==='ArrowRight'?(i+1)%prodi.length:e.key==='ArrowLeft'?(i+prodi.length-1)%prodi.length:e.key==='Home'?0:e.key==='End'?prodi.length-1:-1;if(posisi<0)return;e.preventDefault();pilihProdi(prodi[posisi].kode);document.getElementById(`audit-tab-${prodi[posisi].kode}`)?.focus()}}>{p.jenjang} {p.nama} <span className={styles.jumlahNim} id={`jumlah-nim-${p.kode}`} aria-label={`NIM terpakai: ${hitungan[p.kode]??"belum tersedia"}`}>{hitungan[p.kode]??"—"}</span></button>)}</div>
 {galat&&<p className="v2-error" role="alert">{galat} {cocok?'Snapshot sebelumnya tetap ditampilkan.':''}</p>}
 {kode&&<div id="audit-panel" role="tabpanel" aria-labelledby={`audit-tab-${kode}`} aria-busy={muat}>
 <p className="v2-note">20 urutan per halaman · awal 35 urutan · bertambah 10 bila terlampaui. Kelas pagi dan karyawan memakai urutan bersama; nomor kosong belum menetapkan digit kelas.</p>
 {muat&&<p role="status">Memuat snapshot audit NIM…</p>}
 {cocok&&<><p className={styles.summary}>{slot.filter(s=>s.status==='terpakai').length} terpakai · {slot.filter(s=>s.status==='kosong').length} kosong · {slot.filter(s=>s.status==='dicadangkan').length} dicadangkan · {slot.filter(s=>s.status==='benturan').length} perlu diperiksa · {kapasitas} urutan</p><p className="v2-note">Diperbarui {formatTanggalWaktuId(snapshot.waktu)} WIB. Prefix prodi: <b>{snapshot.prefix}</b>.</p>
 {anomali.length>0&&<div className="v2-error" role="alert">Ada NIM di luar format urutan yang perlu diperiksa:<ul>{anomali.map((r,i)=><li key={i}>{r.nim} · {r.nama} · {r.nomor_daftar}</li>)}</ul></div>}
 <div className={styles.filters} role="group" aria-label="Filter audit NIM">
  <label>Urutan<input aria-label="Filter urutan" inputMode="numeric" maxLength={3} value={filter.urutan} onChange={e=>ubahFilter('urutan',e.target.value.replace(/\D/g,''))} placeholder="Contoh 001"/></label>
  <label>NIM<input aria-label="Filter NIM" inputMode="numeric" value={filter.nim} onChange={e=>ubahFilter('nim',e.target.value)} placeholder="Ketik NIM"/></label>
  <label>Nama<input aria-label="Filter nama" value={filter.nama} onChange={e=>ubahFilter('nama',e.target.value)} placeholder="Ketik nama"/></label>
  <label>No Daftar<input aria-label="Filter No Daftar" value={filter.nomor} onChange={e=>ubahFilter('nomor',e.target.value)} placeholder="Ketik nomor daftar"/></label>
  <label>Kelas<select aria-label="Filter kelas" value={filter.kelas} onChange={e=>ubahFilter('kelas',e.target.value)}><option value="">Semua kelas</option><option value="pagi">Pagi</option><option value="karyawan">Karyawan (malam)</option><option value="tanpa_kelas">Tanpa pembagian kelas (S2)</option><option value="kosong">Belum dialokasikan</option></select></label>
  <label>Status<select aria-label="Filter status" value={filter.status} onChange={e=>ubahFilter('status',e.target.value)}><option value="">Semua status</option>{Object.entries(label).map(([value,nama])=><option key={value} value={value}>{nama}</option>)}</select></label>
 </div><div className={styles.filterActions}><small>{terlihat.length} dari {kapasitas} urutan sesuai filter · pencarian pemakaian saat ini</small><button type="button" disabled={!filterAktif} onClick={()=>{setFilter(filterKosong);setHalaman(0)}}>{filterAktif?`Reset filter (${filterAktif})`:'Reset filter'}</button></div>
 <div className="v2-scroll"><table className={`portal-responsive-table ${styles.table}`} aria-label="Peta urutan NIM"><thead><tr><th scope="col">Urutan</th><th scope="col">NIM</th><th scope="col">Nama</th><th scope="col">No Daftar</th><th scope="col">Kelas</th><th scope="col">Status</th></tr></thead><tbody>{terlihat.slice(awal,awal+20).map(s=><tr key={s.urutan}><th scope="row" data-label="Urutan">{String(s.urutan).padStart(3,'0')}</th><td data-label="NIM">{s.utama.length?s.utama.map((r,i)=><div className={styles.record} key={i}><strong>{r.nim}</strong></div>):<span>Belum dialokasikan</span>}</td><td data-label="Nama">{s.utama.length?s.utama.map((r,i)=><div className={styles.record} key={i}><b>{r.nama}</b></div>):<span>—</span>}{s.riwayat.length>0&&<RiwayatAudit rekam={s.riwayat} utama={s.utama}/>}</td><td data-label="No Daftar">{s.utama.length?s.utama.map((r,i)=><div className={styles.record} key={i}>{r.nomor_daftar}</div>):'—'}</td><td data-label="Kelas">{s.utama.length?s.utama.map((r,i)=><div className={styles.record} key={i}>{kelas(r.nim)}</div>):'—'}</td><td data-label="Status"><strong className={styles.status} data-status={s.status}>{label[s.status]}</strong>{s.status==='kosong'&&s.riwayat.length>0&&<small>Ada riwayat pelepasan</small>}</td></tr>)}</tbody></table></div>
 <div role="navigation" className="nim-pagination" aria-label="Halaman audit NIM"><span role="status">{terlihat.length?`${filterAktif?'Menampilkan':'Urutan'} ${awal+1}–${Math.min(awal+20,terlihat.length)} dari ${terlihat.length} · Halaman ${halamanAktif+1} dari ${jumlahHalaman}`:'Tidak ada urutan yang sesuai dengan filter.'}</span><div><button disabled={halamanAktif===0} onClick={()=>setHalaman(h=>Math.max(0,h-1))}>Sebelumnya</button><button disabled={halamanAktif+1>=jumlahHalaman} onClick={()=>setHalaman(h=>h+1)}>Berikutnya</button></div></div></>}
 </div>}</section></main>;
}
