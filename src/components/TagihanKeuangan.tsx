'use client';
import {formatTanggalId} from '@/lib/format-tanggal-id';
import {useOrbitBusy} from '@/components/OrbitDot';
import {useEffect,useMemo,useRef,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {formatNominal} from './InputRupiah';
import {ConfirmDialog} from './ConfirmDialog';

type Baris={id:string;jenis:string;urutan:number;nominal:number;jatuh_tempo:string;status:string;rincian:unknown;nomor_keuangan:string|null;pembayar:string;pendaftaran_id:string;pendaftaran:{nomor:string;nama:string;telepon:string;kode_prodi:string;status:string}|null};
type Audit={id:string;tagihan_id:string;tindakan:string;nomor_referensi_keuangan:string|null;tanggal_bayar:string|null;catatan:string};
type Form={referensi:string;konfirmator:string;tanggal:string;catatan:string};
const namaJenis:Record<string,string>={pendaftaran:'Biaya daftar',kuliah_pertama:'Kuliah pertama',ipi:'IPI sekali',berkala:'SPP'};
const namaStatus:Record<string,string>={belum_bayar:'Belum bayar',menunggu:'Menunggu konfirmasi',lunas:'Lunas',kedaluwarsa:'Lewat jatuh tempo'};
const hariIni=()=>new Date().toLocaleDateString('sv-SE');

export function TagihanKeuangan({peran}:{peran:'admin'|'operator'}){
 const db=useMemo(()=>createPmbClient(),[]);
 const bukaDariDetail=useRef(false);
 const [baris,setBaris]=useState<Baris[]>([]),[audit,setAudit]=useState<Audit[]>([]);
 const [filter,setFilter]=useState('menunggu'),[nomor,setNomor]=useState<Record<string,string>>({});
 const [pilih,setPilih]=useState(''),[form,setForm]=useState<Form>({referensi:'',konfirmator:'',tanggal:hariIni(),catatan:''});
 const [konfirmasi,setKonfirmasi]=useState<Baris|null>(null),[koreksi,setKoreksi]=useState<Baris|null>(null),[alasan,setAlasan]=useState('');
 const [sibuk,setSibuk]=useOrbitBusy('Memproses tagihan…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 async function muat(){
  const target=new URLSearchParams(window.location.search).get('pendaftaran_id');
  const idValid=target&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target);
  const query=db.from('tagihan').select('id,jenis,urutan,nominal,jatuh_tempo,status,rincian,nomor_keuangan,pembayar,pendaftaran_id,pendaftaran:pendaftaran_id(nomor,nama,telepon,kode_prodi,status)').order('jatuh_tempo',{ascending:false}).limit(300);
  if(idValid)query.eq('pendaftaran_id',target);
  const [{data,error},{data:riwayat,error:galatAudit}]=await Promise.all([
   query,
   db.from('riwayat_verifikasi_pembayaran_pmb').select('id,tagihan_id,tindakan,nomor_referensi_keuangan,tanggal_bayar,catatan').order('urutan',{ascending:false}).limit(600)
  ]);
  if(error||galatAudit)throw Error(error?.message??galatAudit?.message??'Tagihan belum dapat dimuat.');
  const hasil=(data??[]) as unknown as Baris[];
  setBaris(hasil);setAudit((riwayat??[]) as Audit[]);
  if(idValid&&!bukaDariDetail.current){
   bukaDariDetail.current=true;
   const biayaDaftar=hasil.find(t=>t.jenis==='pendaftaran'&&t.status!=='lunas'&&t.nominal>0&&t.pembayar==='calon');
   if(biayaDaftar)mulai(biayaDaftar);
   else setPesan(hasil.some(t=>t.jenis==='pendaftaran'&&t.status==='lunas')?'Biaya daftar sudah tercatat lunas. Kembali ke detail pendaftaran untuk melanjutkan pemeriksaan.':'Tagihan biaya daftar calon ini belum tersedia.');
  }
 }
 useEffect(()=>{void muat().catch(e=>setGalat(e.message))},[db]);
 useEffect(()=>{if(pilih)document.getElementById('form-verifikasi-manual')?.scrollIntoView({behavior:'smooth',block:'start'})},[pilih]);
 const terlihat=baris.filter(t=>(t.jenis==='pendaftaran'||t.pendaftaran?.status==='diterima')&&(filter==='semua'||filter==='belum'&&!t.nomor_keuangan||filter==='tercatat'&&!!t.nomor_keuangan||filter==='menunggu'&&t.status!=='lunas'||filter==='lunas'&&t.status==='lunas'));
 const kelompok=new Map<string,Baris[]>();
 for(const tagihan of terlihat){const isi=kelompok.get(tagihan.pendaftaran_id)??[];isi.push(tagihan);kelompok.set(tagihan.pendaftaran_id,isi)}
 const adaRegistrasi=terlihat.some(t=>t.jenis==='kuliah_pertama');
 const adaLain=terlihat.some(t=>!['pendaftaran','kuliah_pertama'].includes(t.jenis));
 const targetDetail=typeof window==='undefined'?null:new URLSearchParams(window.location.search).get('pendaftaran_id');
 const calonDetail=targetDetail?baris.find(t=>t.pendaftaran_id===targetDetail)?.pendaftaran:null;
 function tampilkanTagihan(t:Baris){
  const a=terakhir.get(t.id);
  return <div className="tagihan-item" key={t.id}>
   {adaLain&&!['pendaftaran','kuliah_pertama'].includes(t.jenis)&&<strong>{namaJenis[t.jenis]??t.jenis}{t.jenis==='berkala'?' '+t.urutan:''}</strong>}
   <b className="tagihan-nominal">Rp{formatNominal(t.nominal)}</b>
   <span>Jatuh tempo {formatTanggalId(t.jatuh_tempo)}</span>
   <span>{namaStatus[t.status]??t.status}{t.pembayar!=='calon'?' · '+t.pembayar:''}</span>
   {t.nomor_keuangan?<small>VA / referensi: {t.nomor_keuangan}</small>:<div className="tagihan-ref"><input aria-label={'Nomor Keuangan '+t.pendaftaran?.nomor+' '+(namaJenis[t.jenis]??t.jenis)} value={nomor[t.id]??''} onChange={e=>setNomor({...nomor,[t.id]:e.target.value})} placeholder="Nomor dari Keuangan"/><button disabled={sibuk||(nomor[t.id]??'').trim().length<3} onClick={()=>void catatNomor(t)}>Catat</button></div>}
   {t.status==='lunas'&&a?.tindakan==='verifikasi_manual'&&<small>Manual · {formatTanggalId(a.tanggal_bayar)} · Ref. {a.nomor_referensi_keuangan}<br/>Alasan: {a.catatan}</small>}
   <div className="tagihan-actions"><button onClick={()=>void salin(t)}>Salin JSON</button>{t.status!=='lunas'&&t.nominal>0&&t.pembayar==='calon'&&<button className="v2-primary" onClick={()=>mulai(t)}>Verifikasi manual</button>}{peran==='admin'&&t.status==='lunas'&&a?.tindakan==='verifikasi_manual'&&<button onClick={()=>{setKoreksi(t);setAlasan('')}}>Koreksi</button>}</div>
  </div>
 }

 const terakhir=new Map<string,Audit>();for(const item of audit)if(!terakhir.has(item.tagihan_id))terakhir.set(item.tagihan_id,item);
 const keluaran=(t:Baris)=>({id_tagihan_pmb:t.id,nomor_pendaftaran:t.pendaftaran?.nomor,nomor_keuangan:t.nomor_keuangan,jenis:t.jenis,urutan:t.urutan,pembayar:t.pembayar,nominal:t.nominal,jatuh_tempo:t.jatuh_tempo,status:t.status,rincian:t.rincian,calon:{nama:t.pendaftaran?.nama,telepon:t.pendaftaran?.telepon,prodi:t.pendaftaran?.kode_prodi}});
 async function salin(t:Baris){try{await navigator.clipboard.writeText(JSON.stringify(keluaran(t),null,2));setPesan('Data tagihan disalin.')}catch{setGalat('Browser tidak mengizinkan salin otomatis.')}}
 function unduh(){const rows=[['id_tagihan_pmb','nomor_pendaftaran','nama','prodi','jenis','urutan','pembayar','nominal','jatuh_tempo','nomor_keuangan','status'],...terlihat.map(t=>[t.id,t.pendaftaran?.nomor??'',t.pendaftaran?.nama??'',t.pendaftaran?.kode_prodi??'',t.jenis,String(t.urutan),t.pembayar,String(t.nominal),t.jatuh_tempo,t.nomor_keuangan??'',t.status])];const csv='\ufeff'+rows.map(r=>r.map(x=>'"'+String(x).replaceAll('"','""')+'"').join(',')).join('\r\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='tagihan-pmb-keuangan.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 async function catatNomor(t:Baris){setSibuk(true);setGalat('');try{const {error}=await db.rpc('catat_nomor_tagihan_keuangan',{p_tagihan:t.id,p_nomor:nomor[t.id]});if(error)throw Error(error.message);await muat();setPesan('Nomor VA atau referensi Keuangan tercatat.')}catch(e){setGalat(e instanceof Error?e.message:String(e))}finally{setSibuk(false)}}
 function mulai(t:Baris){setPilih(t.id);setForm({referensi:'',konfirmator:'',tanggal:hariIni(),catatan:''});setGalat('')}
 function mintaKonfirmasi(t:Baris){if(form.referensi.trim().length<4||form.konfirmator.trim().length<3||!form.tanggal||form.catatan.trim().length<10){setGalat('Isi referensi, nama petugas Keuangan, tanggal pembayaran, dan alasan pengesahan minimal 10 karakter.');return}setKonfirmasi(t)}
 async function verifikasi(){if(!konfirmasi)return;setSibuk(true);setGalat('');try{const {error}=await db.rpc('verifikasi_pembayaran_manual_pmb',{p_tagihan:konfirmasi.id,p_referensi:form.referensi.trim(),p_konfirmator:form.konfirmator.trim(),p_tanggal_bayar:form.tanggal,p_nominal:konfirmasi.nominal,p_catatan:form.catatan.trim()});if(error)throw Error(error.message);await muat();setPilih('');setPesan(konfirmasi.jenis==='pendaftaran'?'Biaya daftar lunas. Kembali ke detail calon untuk memulai pemeriksaan Admisi.':'Pembayaran tercatat lunas berdasarkan konfirmasi Keuangan.')}catch(e){setGalat(e instanceof Error?e.message:String(e))}finally{setSibuk(false);setKonfirmasi(null)}}
 async function batalkan(){if(!koreksi)return;setSibuk(true);setGalat('');try{const {error}=await db.rpc('batalkan_verifikasi_pembayaran_manual_pmb',{p_tagihan:koreksi.id,p_alasan:alasan.trim()});if(error)throw Error(error.message);await muat();setPesan('Verifikasi manual dibatalkan. Riwayat koreksi tersimpan.')}catch(e){setGalat(e instanceof Error?e.message:String(e))}finally{setSibuk(false);setKoreksi(null);setAlasan('')}}
 return <main className="v2-main"><div className="paket-admin-heading"><div><h1>Tagihan dan verifikasi Keuangan</h1><p>VA tetap dikelola Keuangan UTDI. Selama pemberitahuan VA belum terhubung, admin dan operator mencatat konfirmasi Keuangan secara manual.</p></div><button onClick={unduh} disabled={!terlihat.length}>Unduh CSV</button></div>
 {calonDetail&&<p className="v2-note">Biaya pendaftaran <b>{calonDetail.nama}</b> · No. {calonDetail.nomor}. <a href={`${peran==='admin'?'/admin/pendaftaran':'/operator/pendaftaran'}?cari=${encodeURIComponent(calonDetail.nomor)}&detail=${encodeURIComponent(targetDetail??'')}`}>Kembali ke detail calon</a></p>}
 {galat&&<div className="v2-error" role="alert">{galat}</div>}{pesan&&<div className="v2-success" role="status">{pesan}</div>}
 <section className="v2-panel"><div className="v2-toolbar"><label>Tampilkan<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="belum">Belum punya nomor Keuangan</option><option value="tercatat">Nomor Keuangan tercatat</option><option value="menunggu">Belum lunas</option><option value="lunas">Lunas</option><option value="semua">Semua tagihan</option></select></label><span>{kelompok.size} calon · {terlihat.length} tagihan</span></div>
 <div className="v2-scroll"><table className="tagihan-grup"><thead><tr><th>Calon / nomor daftar</th><th>Biaya daftar</th>{adaRegistrasi&&<th>Registrasi / kuliah pertama</th>}{adaLain&&<th>Tagihan lain</th>}</tr></thead><tbody>{[...kelompok.values()].map(isi=>{const calon=isi[0].pendaftaran;return <tr key={isi[0].pendaftaran_id}><th><strong>{calon?.nama??'Nama belum tersedia'}</strong><small>No. {calon?.nomor??'—'}</small><small>{calon?.kode_prodi??'—'}</small></th><td>{isi.filter(t=>t.jenis==='pendaftaran').map(tampilkanTagihan)}</td>{adaRegistrasi&&<td>{isi.filter(t=>t.jenis==='kuliah_pertama').map(tampilkanTagihan)}</td>}{adaLain&&<td>{isi.filter(t=>!['pendaftaran','kuliah_pertama'].includes(t.jenis)).map(tampilkanTagihan)}</td>}</tr>})}</tbody></table></div>{!terlihat.length&&<p>Tidak ada tagihan pada filter ini.</p>}
 {pilih&&baris.filter(t=>t.id===pilih&&t.status!=='lunas').map(t=><div className="tagihan-verifikasi" id="form-verifikasi-manual" key={t.id}><h2>Verifikasi {t.jenis==='pendaftaran'?'biaya pendaftaran':'pembayaran registrasi'} · {t.pendaftaran?.nomor}</h2><p>Calon: <b>{t.pendaftaran?.nama}</b>. Isi hanya setelah Keuangan UTDI mengonfirmasi pembayaran <b>Rp{formatNominal(t.nominal)}</b>.</p><div className="tagihan-verifikasi-grid"><label>Referensi dari Keuangan *<input value={form.referensi} maxLength={100} onChange={e=>setForm({...form,referensi:e.target.value})} placeholder="Nomor transaksi atau konfirmasi"/></label><label>Nama petugas Keuangan yang mengonfirmasi *<input value={form.konfirmator} maxLength={120} onChange={e=>setForm({...form,konfirmator:e.target.value})}/></label><label>Tanggal pembayaran *<input type="date" max={hariIni()} value={form.tanggal} onChange={e=>setForm({...form,tanggal:e.target.value})}/></label><label>Alasan pembayaran dinyatakan sah *<textarea value={form.catatan} maxLength={1000} minLength={10} onChange={e=>setForm({...form,catatan:e.target.value})} placeholder="Contoh: Transfer diterima pada rekening UTDI; diverifikasi oleh Keuangan melalui mutasi bank tanggal ..."/></label></div><div className="v2-toolbar"><button className="v2-primary" disabled={sibuk||form.catatan.trim().length<10} onClick={()=>mintaKonfirmasi(t)}>{t.jenis==='pendaftaran'?'Tandai biaya daftar lunas':'Tandai registrasi lunas'}</button><button disabled={sibuk} onClick={()=>setPilih('')}>Batal</button></div></div>)}
 </section>
 {koreksi&&<div className="tagihan-verifikasi"><label>Alasan koreksi verifikasi manual *<input value={alasan} maxLength={1000} onChange={e=>setAlasan(e.target.value)} placeholder="Minimal 10 karakter"/></label><button disabled={alasan.trim().length<10||sibuk} onClick={()=>void batalkan()}>Batalkan verifikasi dan simpan riwayat</button><button onClick={()=>setKoreksi(null)}>Tutup</button></div>}
 <ConfirmDialog open={!!konfirmasi} title={konfirmasi?.jenis==='pendaftaran'?'Verifikasi biaya pendaftaran?':'Verifikasi pembayaran registrasi?'} description={konfirmasi?`Keuangan mengonfirmasi Rp${formatNominal(konfirmasi.nominal)} dengan referensi ${form.referensi.trim()}. Pencatatan ini membuka tahap berikutnya sesuai jenis tagihan.`:''} confirmLabel="Ya, tandai lunas" busy={sibuk} onCancel={()=>setKonfirmasi(null)} onConfirm={()=>void verifikasi()}/>
 </main>;
}
