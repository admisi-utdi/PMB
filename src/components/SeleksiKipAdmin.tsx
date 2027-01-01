'use client';

import {useEffect,useMemo,useRef,useState} from 'react';
import {Check,CircleX,Files,MessageSquareText,Pencil,ReceiptText,Save,TriangleAlert,UserMinus} from 'lucide-react';
import {createPmbClient} from '@/lib/supabase';
import {KipSummaryCards} from './KipSummaryCards';
import {pesanPembiayaanKip} from '@/lib/pembayaran-pmb';
import {pindahTabDenganKeyboard} from '@/lib/tab-keyboard';
import {BerkasTahap3Admin} from './BerkasTahap3';
import {RekapPencalonanKip,type PencalonanKip} from './RekapPencalonanKip';
import {useOrbitBusy} from './OrbitDot';
import {useToast} from './Toast';
import {ConfirmDialog} from './ConfirmDialog';
import {MenuAksi} from './MenuAksi';
import {GrupKipAdmin} from './GrupKipAdmin';
import {PenjadwalanKip} from './PenjadwalanKip';
import {useTidakLolosKip} from './TidakLolosKip';
import {KuotaKip,bacaKuotaKip} from './KuotaKip';
import {BeritaAcaraVervalKip} from './BeritaAcaraVervalKip';
import {LampiranSkKip} from './LampiranSkKip';
import {BulkRekeningKip} from './BulkRekeningKip';
import {PemeriksaanDokumenKipAdmin} from './PemeriksaanDokumenKipAdmin';
import {PeringkatTpaKip} from './PeringkatTpaKip';
import {ModalDetailCalon,pemicuDetailCalon,type BukaDetailCalon,type RingkasanCalon} from './ModalDetailCalon';
import {useAkunPortal} from './PortalShell';
import {AksiPenerimaanKip,DialogPenerimaanKip,type KonfirmasiPmbKip,type StatusPmbKip} from './PenerimaanKip';

type Klien=ReturnType<typeof createPmbClient>;
type KonfirmasiKip={
  nama:string;nomor:string|null;tujuan:string;jenis:string;mundur:boolean;alasan:string;
  kodeProdi:string|null;
  proses:()=>void;
};
type Impor={cocok:number;belum_pmb:number;perlu_periksa:number;tersimpan:number;masalah:{baris:number;masalah:string}[]};
type Calon=StatusPmbKip&{
  kartu_kip:string|null;
  ditetapkan_pada:string|null;berkas_siap:boolean;nik:string|null;jenis_kip:'reguler'|'aspirasi'|null;kode_prodi:string;kode_prodi_2:string|null;
  nomor_kip:string|null;desil:string|null;prodi_1:string|null;prodi_2:string|null;
  status_prodi:'cocok'|'berbeda'|'periksa'|'belum';web1:string|null;web2:string|null;tinjau_prodi:boolean;
  status_portal:'cocok'|'belum'|'periksa'|'belum_pmb';nilai_tpa:number|null;jadwal_wawancara:string|null;
  hasil_wawancara:string;catatan:string|null;dicalonkan_pada:string|null;
  mundur_pada:string|null;pmb_mundur:boolean;bisa_dicalonkan:boolean;
  alasan_mundur?:string|null;verifikasi_tarif_kip?:'menunggu'|'subsidi'|'normal'|null;persetujuan_subsidi_kip?:string|null;biaya_berkala?:number|null;
  riwayat_wawancara?:{jadwal_lama:string|null;jadwal_baru:string;hasil_lama:string;catatan_lama:string;dicatat_pada:string}[]|null;
};
const kolom=['No. PMB','Nama calon','NIK','NIM','Desil','Kartu KIP','Jenis KIP','TPA','Wawancara','Pencalonan','Penetapan','Aksi'];
const hasilWawancara={belum:'Belum wawancara',pending:'Perlu wawancara ulang',lulus:'Layak dicalonkan',tidak_lulus:'Tidak layak'};
const labelTahun=(tahun:string)=>tahun+'/'+(Number(tahun)+1);
const perHalaman=15;
const tabKip={seleksi:'Seleksi',peringkat:'Peringkat TPA',jadwal:'Penjadwalan',rekap:'Pencalonan & Penetapan',kuota:'Kuota KIP',verval:'Berita Acara Verval',sk:'Lampiran SK',rekening:'Bulk Rekening',tidak_mundur:'Pemeriksaan Dokumen'};
const tabelKip={
  pmb:{judul:'Hasil pencocokan pendaftar PMB',kosong:'Belum ada pendaftar KIP di PMB yang sesuai.'},
  impor:{judul:'Data Kementerian yang belum cocok',kosong:'Tidak ada peserta impor yang belum cocok pada pilihan ini.'},
} as const;
type Kelompok=keyof typeof tabelKip;
type Daftar=Record<Kelompok,Calon[]>;
const awalHalaman={pmb:0,impor:0};
const daftarKosong:Daftar={pmb:[],impor:[]};

function CentangKip({cocok,label}:{cocok:boolean;label?:string}){
  return <span className="kip-centang" data-cocok={cocok} title={label}
    role={label?'img':undefined} aria-label={label} aria-hidden={!label}>
    <Check size={14} strokeWidth={3} aria-hidden="true"/>
  </span>;
}

function DialogProdiKip({db,calon:c,namaProdi,tutup,selesai}:{
  db:Klien;calon:Calon;namaProdi:(kode:string)=>string;tutup:()=>void;selesai:()=>void;
}){
  const dialog=useRef<HTMLDialogElement>(null);
  const [sibuk,setSibuk]=useState(false),[galat,setGalat]=useState(''),[tujuan,setTujuan]=useState('');
  useEffect(()=>{dialog.current?.showModal()},[]);
  const terkunci=!!c.ditetapkan_pada||!!c.nim||!!c.mundur_pada||c.pmb_mundur||!c.bisa_dicalonkan;
  const valid=c.status_prodi==='berbeda'&&!!c.web1&&!!c.web2&&c.web1!==c.web2;
  const tinjau=!!c.dicalonkan_pada;
  const ditetapkan=!!c.ditetapkan_pada&&!c.nim&&!c.mundur_pada&&!c.pmb_mundur
    &&['dikirim','diperiksa'].includes(c.status_pmb??'')&&c.hasil_pembiayaan!=='tidak_lolos';
  const tinjauFinal=ditetapkan&&!!c.prodi_dicalonkan&&[c.web1,c.web2].includes(c.prodi_dicalonkan);
  const tersedia=valid&&(!terkunci||tinjauFinal);
  const boleh=tersedia&&(tinjauFinal||!tinjau||!!tujuan)&&!sibuk;
  async function sesuaikan(){
    if(!boleh)return;
    setSibuk(true);setGalat('');
    try{
      const {error}=await db.rpc(tinjauFinal?'tinjau_penetapan_kip_pmb':'sesuaikan_prodi_kip_pmb',{
        p_id:c.id,p_revisi:c.revisi,p_nomor_kip:c.nomor_kip,
        p_pmb:[c.kode_prodi,c.kode_prodi_2],p_web:[c.web1,c.web2],p_tujuan:tinjauFinal?c.prodi_dicalonkan:tujuan||null});
      if(error)throw Error(error.message);
      selesai();
    }catch(error){setGalat(error instanceof Error?error.message:'Koreksi belum tersimpan.');setSibuk(false)}
  }
  return <dialog ref={dialog} aria-labelledby="judul-prodi-kip" className="pmb-confirm-dialog kip-dialog-prodi"
    data-sedang-edit="true" onCancel={e=>{e.preventDefault();if(!sibuk)tutup()}}>
    <div className="pmb-confirm-content">
      <h2 id="judul-prodi-kip">Periksa pilihan prodi</h2>
      <p><strong>{c.nama}</strong> · No. PMB {c.nomor}</p>
      <div className="kip-banding">
        <strong>Pilihan</strong><strong>PMB UTDI</strong><strong>Web KIP</strong>
        <span>1</span><span>{namaProdi(c.kode_prodi)}</span><b>{c.prodi_1||'Kosong'}</b>
        <span>2</span><span>{c.kode_prodi_2?namaProdi(c.kode_prodi_2):'Kosong'}</span><b>{c.prodi_2||'Kosong'}</b>
      </div>
      {c.tinjau_prodi&&<p>Pilihan Web KIP berubah saat impor ulang. Periksa kembali data Kementerian.</p>}
      {tinjau&&<p>{c.ditetapkan_pada?'Prodi penetapan':'Prodi pencalonan saat ini'} <b>{c.prodi_dicalonkan&&namaProdi(c.prodi_dicalonkan)}</b>.</p>}
      {ditetapkan&&valid?(tinjauFinal?
        <p>Setelah dikonfirmasi, urutan pilihan mengikuti Web KIP. Prodi penetapan, kuota, dan tagihan tetap sama. Tinjauan Admin dicatat dalam riwayat.</p>:
        <p role="alert">Prodi penetapan tidak tercantum dalam pilihan baru. Penerimaan PMB ditahan. Periksa sumber data bersama pengelola KIP.</p>):
        terkunci&&!ditetapkan?<p>Koreksi biasa sudah ditutup. Perlu pemeriksaan khusus oleh Admin.</p>:
        !valid?<p>Pastikan dua pilihan prodi Web KIP terisi, berbeda, dan dikenali sebagai prodi S1 UTDI. Periksa file dan impor ulang.</p>:
        <>
          {tinjau&&<label>Konfirmasi prodi pencalonan<select disabled={sibuk} value={tujuan} onChange={e=>setTujuan(e.target.value)}>
            <option value="">Pilih prodi setelah meninjau</option>
            {[c.web1,c.web2].map(k=>k&&<option key={k} value={k}>{namaProdi(k)}</option>)}
          </select></label>}
          <p>Pilihan PMB akan mengikuti urutan Web KIP. Biaya, nilai TPA, wawancara, dan berkas tetap sama. Koreksi dicatat dalam riwayat.</p>
        </>}
      {galat&&<p role="alert" className="v2-error">{galat}</p>}
      <div className="pmb-confirm-actions">
        <button type="button" disabled={sibuk} onClick={tutup}>{tersedia?'Batal':'Tutup'}</button>
        {tersedia&&<button type="button" className="v2-primary" disabled={!boleh} onClick={()=>void sesuaikan()}>
          {sibuk?'Menyimpan…':tinjauFinal?'Konfirmasi pilihan Web KIP':'Sesuaikan dengan Web KIP'}
        </button>}
      </div>
    </div>
  </dialog>;
}

function keWib(value:string|null){
  return value?new Date(Date.parse(value)+7*3600000).toISOString().slice(0,16):'';
}

function ImporKip({db,tahun,selesai}:{db:Klien;tahun:string;selesai:()=>void}){
  const toast=useToast();
  const [file,setFile]=useState<File|null>(null),[hasil,setHasil]=useState<Impor|null>(null);
  const [sibuk,setSibuk]=useOrbitBusy('Memeriksa ekspor KIP…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
  async function proses(tindakan:'pratinjau'|'simpan'){
    if(!file||sibuk)return;
    setSibuk(true);setGalat('');setPesan('');
    try{
      const {data:{session}}=await db.auth.getSession();
      if(!session)throw Error('Silakan masuk kembali.');
      const form=new FormData();
      form.append('file',file);form.append('tahun',tahun);form.append('tindakan',tindakan);
      const response=await fetch('/api/admin/impor-kip',{method:'POST',headers:{Authorization:'Bearer '+session.access_token},body:form});
      const data=await response.json().catch(()=>null);
      if(!response.ok||!data)throw Error(data?.pesan??'Ekspor KIP belum dapat diproses.');
      if(tindakan==='pratinjau')setHasil(data);
      else{
        setHasil(null);
        setPesan(data.tersimpan+' baris diperbarui. '+data.perlu_periksa+' baris perlu diperiksa. Unggahan ulang dengan data yang sama tidak menambah data.');
        toast('sukses','Impor KIP selesai. '+data.tersimpan+' baris diperbarui.');
        selesai();
      }
    }catch(error){
      setGalat(error instanceof Error?error.message:'Ekspor tidak dapat diproses.');
      toast('galat',tindakan==='simpan'?'Impor KIP belum dapat dikonfirmasi.':'Pratinjau impor KIP belum tersedia.');
    }
    finally{setSibuk(false)}
  }
  return <details className="v2-prodi"><summary>Impor data KIP Kementerian</summary>
    <p>Unggah ekspor XLSX atau CSV untuk TA {labelTahun(tahun)}. File Excel dari portal KIP bisa langsung diunggah, termasuk nomor pendaftaran dengan titik pemisah.</p>
    <p className="v2-note">Impor ulang memperbarui Desil dan data Kementerian untuk NIK yang sama. Jenis KIP, nilai TPA, wawancara, dan keputusan UTDI tetap tersimpan.</p>
    <div className="v2-toolbar">
      <label>Ekspor KIP Kementerian<input type="file" accept=".xlsx,.csv" disabled={sibuk}
        onChange={e=>{setFile(e.target.files?.[0]??null);setHasil(null);setPesan('');setGalat('')}}/></label>
      <button type="button" disabled={!file||sibuk} onClick={()=>void proses('pratinjau')}>Pratinjau impor</button>
    </div>
    {galat&&<p className="v2-error" role="alert">{galat}</p>}
    {pesan&&<p className="v2-success" role="status">{pesan}</p>}
    {hasil&&<section className="v2-panel" aria-label="Hasil pratinjau impor">
      <p><strong>{hasil.cocok} NIK cocok · {hasil.belum_pmb} belum ada di PMB · {hasil.perlu_periksa} perlu diperiksa</strong></p>
      {hasil.belum_pmb>0&&<p>Baris yang valid dan belum ada di PMB akan cocok otomatis setelah calon mendaftarkan KIP di UTDI.</p>}
      {hasil.masalah.length>0&&<ul>{hasil.masalah.map(item=><li key={item.baris}>{'Baris '+item.baris+' · '+item.masalah}</li>)}</ul>}
      {hasil.perlu_periksa>hasil.masalah.length&&<p>Menampilkan 50 baris pertama yang perlu diperiksa.</p>}
      <button type="button" className="v2-primary" disabled={sibuk||hasil.cocok+hasil.belum_pmb===0}
        onClick={()=>void proses('simpan')}>Simpan baris valid</button>
    </section>}
  </details>;
}

function DialogKeputusanKip({db,tahun,keputusan:k,tutup}:{db:Klien;tahun:number;keputusan:KonfirmasiKip;tutup:()=>void}){
  const [kursi,setKursi]=useState<{kuota:number;sisa:number}|null>(null);
  const [galat,setGalat]=useState('');
  useEffect(()=>{
    if(k.mundur)return;
    if(!k.jenis){setGalat('Pilih jenis KIP sebelum menetapkan calon.');return}
    let aktif=true;
    // Ambil kuota terbaru saat membuka dialog. Database memeriksanya lagi ketika disimpan.
    void bacaKuotaKip(db,tahun).then(rows=>{
      if(!aktif)return;
      const q=rows.find(item=>item.kode_prodi===k.kodeProdi&&item.jenis_kip===k.jenis);
      if(q?.kuota==null)setGalat('Kuota prodi ini belum diatur. Buka tab Kuota KIP terlebih dahulu.');
      else if(q.ditetapkan>=q.kuota)setGalat('Kuota penuh. Sudah ditetapkan '+q.ditetapkan+' dari '+q.kuota+' kursi.');
      else setKursi({kuota:q.kuota,sisa:q.kuota-q.ditetapkan});
    }).catch(()=>{if(aktif)setGalat('Kuota belum dapat diperiksa. Tutup dan coba lagi.')});
    return()=>{aktif=false};
  },[db,k,tahun]);
  const memuat=!k.mundur&&!galat&&!kursi;
  return <ConfirmDialog open danger={k.mundur} alertOnly={!!galat} busy={memuat}
    title={k.mundur?'Catat pengunduran diri?':galat?'Penetapan belum bisa dilakukan':'Tetapkan penerima KIP?'}
    description={k.mundur?'Pencalonan KIP calon ini akan ditutup.':galat||(memuat?'Memeriksa kuota…':
      'KIP Kuliah menanggung 100% biaya registrasi. Setelah penetapan, sistem mencatat registrasi lunas. Selanjutnya, pilih Terima di PMB.')}
    confirmLabel={galat?'Tutup':k.mundur?'Catat pengunduran diri':'Tetapkan penerima KIP'}
    onCancel={tutup} onConfirm={()=>{if(memuat)return;tutup();if(!galat)k.proses()}}>
    <dl className="kip-konfirmasi kip-konfirmasi-seleksi">
      <div><dt>Nama calon</dt><dd>{k.nama}</dd></div>
      <div><dt>No. PMB</dt><dd>{k.nomor||'—'}</dd></div>
      <div><dt>Program studi</dt><dd>{k.tujuan}</dd></div>
      <div><dt>Jenis KIP</dt><dd>{k.jenis==='reguler'?'Reguler':k.jenis==='aspirasi'?'Aspirasi':'Belum dipilih'}</dd></div>
      {k.mundur&&<div><dt>Alasan mundur</dt><dd>{k.alasan}</dd></div>}
      {kursi&&<>
        <div><dt>Kuota prodi</dt><dd>{kursi.kuota} · TA {labelTahun(String(tahun))}</dd></div>
        <div><dt>Sisa kuota</dt><dd>{kursi.sisa} → {kursi.sisa-1}{kursi.sisa===1?' · Kursi terakhir':''}</dd></div>
        <div><dt>Tagihan calon</dt><dd>Rp0 · Lunas KIP</dd></div>
      </>}
    </dl>
  </ConfirmDialog>;
}

export function SeleksiKipAdmin(){
  const toast=useToast();
  const akun=useAkunPortal();
  const db=useMemo(createPmbClient,[]);
  const [tab,setTab]=useState<keyof typeof tabKip>('seleksi');
  const [detail,setDetail]=useState<RingkasanCalon|null>(null);
  const [keputusan,setKeputusan]=useState<KonfirmasiKip|null>(null);
  const [penerimaan,setPenerimaan]=useState<StatusPmbKip|null>(null);
  const [rekap,setRekap]=useState<PencalonanKip[]|null>(null);
  const [tahun,setTahun]=useState(''),[daftarTahun,setDaftarTahun]=useState<string[]>([]),[prodi,setProdi]=useState<Record<string,string>>({});
  const [konfirmasi,setKonfirmasi]=useState('');
  const [filter,setFilter]=useState('semua'),[periksa,setPeriksa]=useState<Calon|null>(null);
  const [cari,setCari]=useState(''),[kata,setKata]=useState(''),[halaman,setHalaman]=useState(awalHalaman),[versi,setVersi]=useState(0);
  const [daftar,setDaftar]=useState<Daftar>(daftarKosong),[muat,setMuat]=useState(false),[galat,setGalat]=useState('');
  const halamanRef=useRef<HTMLElement>(null);
  useEffect(()=>{
    const nomor=new URLSearchParams(window.location.search).get('cari')?.trim().slice(0,100);
    if(nomor){setCari(nomor);setKata(nomor)}
    let hidup=true;
    void Promise.all([
      db.from('konfigurasi_pmb').select('tahun_akademik_mulai,status').order('tahun_akademik_mulai',{ascending:false}),
      db.from('program_studi').select('kode,nama')
    ]).then(([periode,program])=>{
      if(!hidup)return;
      if(periode.error||program.error){setGalat('Tahun akademik atau prodi belum dapat dimuat.');return;}
      const tahunPmb=periode.data??[];
      setDaftarTahun(Array.from(new Set(tahunPmb.map(item=>String(item.tahun_akademik_mulai)))));
      const awal=tahunPmb.find(item=>item.status==='terbit')??tahunPmb[0];
      setTahun(awal?String(awal.tahun_akademik_mulai):'');
      setProdi(Object.fromEntries((program.data??[]).map(item=>[item.kode,item.nama])));
    });
    return()=>{hidup=false};
  },[db]);
  useEffect(()=>{
    if(!tahun||tab==='peringkat'||tab==='jadwal'||tab==='kuota'||tab==='verval'||tab==='sk'||tab==='rekening'||tab==='tidak_mundur')return;
    let hidup=true;
    let berjalan=false;
    async function baca(otomatis=false){
      const sedangEdit=()=>halamanRef.current?.querySelector('[data-sedang-edit="true"]');
      if(berjalan||(otomatis&&document.hidden)||(tab==='seleksi'&&sedangEdit()&&otomatis))return;
      berjalan=true;
      if(!otomatis)setMuat(true);
      try{
        if(tab==='rekap'){
          const {data,error}=await db.rpc('rekap_pencalonan_kip_pmb',{p_tahun:Number(tahun)});
          if(!hidup)return;
          if(error)throw Error(error.message);
          setRekap(data);setGalat('');
          return;
        }
        const {data,error}=await db.rpc('daftar_pencocokan_kip_pmb',{p_tahun:Number(tahun),p_cari:kata,p_filter:filter,
          p_offset_pmb:halaman.pmb*perHalaman,p_offset_impor:halaman.impor*perHalaman});
        if(!hidup||(otomatis&&sedangEdit()))return;
        if(error)throw Error(error.message);
        const baru:Daftar=data;
        setDaftar(baru);setGalat('');
        const pmb=halaman.pmb&&!baru.pmb.length?halaman.pmb-1:halaman.pmb;
        const impor=halaman.impor&&!baru.impor.length?halaman.impor-1:halaman.impor;
        if(pmb!==halaman.pmb||impor!==halaman.impor)setHalaman({pmb,impor});
      }catch(error){if(hidup)setGalat(error instanceof Error?error.message:'Pencocokan KIP belum dapat dimuat.');}
      finally{berjalan=false;if(hidup)setMuat(false);}
    }
    const perbarui=()=>void baca(true);
    void baca();
    const timer=window.setInterval(perbarui,30000);
    window.addEventListener('focus',perbarui);
    document.addEventListener('visibilitychange',perbarui);
    return()=>{hidup=false;window.clearInterval(timer);window.removeEventListener('focus',perbarui);document.removeEventListener('visibilitychange',perbarui);};
  },[db,tahun,kata,halaman,versi,tab,filter]);
  const namaProdi=(kode:string)=>prodi[kode]??kode;
  return <main ref={halamanRef} className="v2-main kip-kelola">
    <h1>Kelola KIP Kuliah</h1>
    {keputusan&&<DialogKeputusanKip db={db} tahun={Number(tahun)} keputusan={keputusan} tutup={()=>setKeputusan(null)}/>}
    {penerimaan&&<DialogPenerimaanKip calon={penerimaan} db={db} prodi={namaProdi(penerimaan.prodi_dicalonkan!)}
      tutup={()=>{setPenerimaan(null);setVersi(v=>v+1)}}/>}
    {detail&&<ModalDetailCalon db={db} calon={detail} namaProdi={namaProdi} tutup={()=>setDetail(null)}/>}
    {periksa&&<DialogProdiKip db={db} calon={periksa} namaProdi={namaProdi}
      tutup={()=>{setPeriksa(null);setVersi(v=>v+1)}} selesai={()=>{
        setKonfirmasi('Pilihan prodi '+periksa.nama+' sudah disesuaikan dengan Web KIP.');
        toast('sukses','Pilihan prodi disesuaikan dengan Web KIP.');
        setPeriksa(null);setVersi(v=>v+1);
      }}/>}
    {galat&&<p role="alert" className="v2-error">{galat}</p>}
    <section className="v2-panel">
      <div className="kip-bagian">
        <div role="tablist" aria-label="Kelola KIP" className="v2-tabs kip-tabs" onKeyDown={pindahTabDenganKeyboard}>
          {(['seleksi','peringkat','jadwal','rekap','kuota','verval','sk','rekening','tidak_mundur'] as const).filter(k=>!['peringkat','verval','sk','rekening','tidak_mundur'].includes(k)||akun?.peran==='admin').map(k=><button key={k} type="button" role="tab" id={'tab-kip-'+k}
            aria-selected={tab===k} aria-controls={'panel-kip-'+k} tabIndex={tab===k?0:-1} className={tab===k?'aktif':''}
            onClick={()=>{if(k!==tab){setGalat('');setKonfirmasi('');setTab(k)}}}>{tabKip[k]}</button>)}
        </div>
        <label>Tahun akademik<select value={tahun} onChange={e=>{setTahun(e.target.value);setKonfirmasi('');setHalaman(awalHalaman);setDaftar(daftarKosong);setRekap(null)}}>
          <option value="" disabled>Pilih tahun akademik</option>
          {daftarTahun.map(item=><option key={item} value={item}>{labelTahun(item)}</option>)}
        </select></label>
      </div>
      {tahun&&akun?.peran==='admin'&&<KipSummaryCards key={tahun} tahun={tahun} versi={versi}/>}
      <div hidden={tab!=='seleksi'}>{tahun&&<ImporKip key={tahun} db={db} tahun={tahun} selesai={()=>setVersi(v=>v+1)}/>}</div>
      {tab==='seleksi'&&tahun&&akun?.peran==='admin'&&<GrupKipAdmin key={tahun} db={db} tahun={tahun}/>}
    </section>
    <div role="tabpanel" id="panel-kip-kuota" aria-labelledby="tab-kip-kuota" hidden={tab!=='kuota'}>
      {tab==='kuota'&&tahun&&<KuotaKip key={tahun} db={db} tahun={Number(tahun)} perHalaman={perHalaman} bukaDetail={setDetail}/>}
    </div>
    <div role="tabpanel" id="panel-kip-peringkat" aria-labelledby="tab-kip-peringkat" hidden={tab!=='peringkat'}>
      {tab==='peringkat'&&tahun&&akun?.peran==='admin'&&<PeringkatTpaKip key={tahun} db={db} tahun={Number(tahun)} bukaDetail={setDetail}/>}
    </div>
    <div role="tabpanel" id="panel-kip-jadwal" aria-labelledby="tab-kip-jadwal" hidden={tab!=='jadwal'}>
      {tab==='jadwal'&&tahun&&<PenjadwalanKip key={tahun} db={db} tahun={Number(tahun)} namaProdi={namaProdi} perHalaman={perHalaman} bukaDetail={setDetail}/>}
    </div>
    <div role="tabpanel" id="panel-kip-rekap" aria-labelledby="tab-kip-rekap" hidden={tab!=='rekap'}>
      {tab==='rekap'&&muat&&<p role="status">Memuat rekap KIP…</p>}
      {rekap&&<RekapPencalonanKip key={tahun} daftar={rekap} namaProdi={namaProdi} perHalaman={perHalaman} bukaDetail={setDetail} terima={setPenerimaan}/>}
    </div>
    <div role="tabpanel" id="panel-kip-verval" aria-labelledby="tab-kip-verval" hidden={tab!=='verval'}>
      {tab==='verval'&&tahun&&akun?.peran==='admin'&&<BeritaAcaraVervalKip key={tahun} db={db} tahun={Number(tahun)}/>}
    </div>
    <div role="tabpanel" id="panel-kip-sk" aria-labelledby="tab-kip-sk" hidden={tab!=='sk'}>
      {tab==='sk'&&tahun&&akun?.peran==='admin'&&<LampiranSkKip key={tahun} db={db} tahun={Number(tahun)}/>}
    </div>
    <div role="tabpanel" id="panel-kip-rekening" aria-labelledby="tab-kip-rekening" hidden={tab!=='rekening'}>
      {tab==='rekening'&&tahun&&akun?.peran==='admin'&&<BulkRekeningKip key={tahun} db={db} tahun={Number(tahun)}/>}
    </div>
    <div role="tabpanel" id="panel-kip-tidak_mundur" aria-labelledby="tab-kip-tidak_mundur" hidden={tab!=='tidak_mundur'}>
      {tab==='tidak_mundur'&&tahun&&akun?.peran==='admin'&&<PemeriksaanDokumenKipAdmin key={tahun} db={db} tahun={Number(tahun)}/>}
    </div>
    <div role="tabpanel" id="panel-kip-seleksi" aria-labelledby="tab-kip-seleksi" hidden={tab!=='seleksi'}>
    {tahun&&<section className="v2-panel">
      <form className="v2-toolbar" onSubmit={e=>{e.preventDefault();setKata(cari.trim());setHalaman(awalHalaman);setVersi(v=>v+1)}}>
        <label>Cari calon<input type="search" maxLength={100} placeholder="Nama, NIK, nomor PMB, atau nomor KIP" value={cari} onChange={e=>setCari(e.target.value)}/></label>
        <button type="submit" disabled={muat}>Cari</button>
      </form>
      {konfirmasi&&<p role="status" className="v2-success">{konfirmasi}</p>}
      {muat&&<p role="status">Memuat pendaftar KIP…</p>}
    </section>}
    {tahun&&(['pmb','impor'] as const).map(k=>{
      const calon=daftar[k],judul=tabelKip[k].judul;
      const tampil=calon.slice(0,perHalaman);
      function pindahHalaman(tombol:HTMLButtonElement,arah:-1|1){
        setHalaman(h=>({...h,[k]:h[k]+arah}));
        tombol.closest('section')?.scrollIntoView({block:'start'});
      }
      return <section key={k} className="v2-panel" aria-label={judul}>
        <h2>{judul}</h2>
        {k==='pmb'&&<div className="kip-kecocokan">
          <div className="kip-legenda">
            <span><CentangKip cocok/> Cocok</span>
            <span><TriangleAlert size={16} aria-hidden="true"/> Periksa prodi</span>
            <span><CentangKip cocok={false}/> NIK belum cocok</span>
          </div>
          <label>Kecocokan prodi<select value={filter} onChange={e=>{
            setFilter(e.target.value);setHalaman(h=>({...h,pmb:0}));setKonfirmasi('');
          }}>
            <option value="semua">Semua</option>
            <option value="cocok">NIK dan prodi cocok</option>
            <option value="berbeda">Prodi berbeda atau berubah</option>
            <option value="periksa">Prodi tidak dikenali / tidak lengkap</option>
            <option value="belum">NIK belum cocok</option>
          </select></label>
        </div>}
        {!muat&&!galat&&!calon.length&&<p>{tabelKip[k].kosong}</p>}
        {calon.length>0&&<div className="v2-scroll kip-antrean-scroll"><table aria-label={judul} className="portal-responsive-table kip-antrean"><thead><tr>
          {kolom.map(label=><th key={label} scope="col">{label}</th>)}
        </tr></thead><tbody>
          {tampil.map(item=><BarisKip key={[tahun,item.id??item.nik,item.revisi,item.verifikasi_tarif_kip,item.persetujuan_subsidi_kip].join(':')} calon={item} periksa={setPeriksa} bukaDetail={setDetail} konfirmasi={setKeputusan}
            tahun={tahun} db={db} namaProdi={namaProdi} terima={setPenerimaan} selesai={(ditetapkan,pesan)=>{
              setKonfirmasi(pesan??(ditetapkan?'KIP ditetapkan untuk '+item.nama+'. Biaya registrasi lunas melalui KIP Kuliah (100%). Lanjutkan dengan Terima di PMB.':'Data seleksi tersimpan untuk '+(item.nama||item.nomor||'calon ini')+'.'));
              setVersi(v=>v+1);
            }}/>)}
        </tbody></table></div>}
        {tampil.length>0&&<div role="navigation" aria-label={'Halaman '+judul} className="nim-pagination">
          <span aria-live="polite">Halaman {halaman[k]+1} · {tampil.length} data</span>
          <div>
            <button type="button" disabled={muat||halaman[k]===0} onClick={e=>pindahHalaman(e.currentTarget,-1)}>Sebelumnya</button>
            <button type="button" disabled={muat||calon.length<=perHalaman} onClick={e=>pindahHalaman(e.currentTarget,1)}>Berikutnya</button>
          </div>
        </div>}
      </section>;
    })}
    </div>
  </main>;
}

function BarisKip({db,calon:c,tahun,namaProdi,selesai,periksa,bukaDetail,konfirmasi,terima}:{
  db:Klien;calon:Calon;tahun:string;namaProdi:(kode:string)=>string;selesai:(ditetapkan?:boolean,pesan?:string)=>void;terima:KonfirmasiPmbKip;
  periksa:(calon:Calon)=>void;bukaDetail:BukaDetailCalon;konfirmasi:(data:KonfirmasiKip)=>void;
}){
  const toast=useToast();
  const [edit,setEdit]=useState(false);
  const [jenis,setJenis]=useState(c.jenis_kip??''),[nilai,setNilai]=useState(String(c.nilai_tpa??''));
  const [jadwal,setJadwal]=useState(keWib(c.jadwal_wawancara)),[hasil,setHasil]=useState(c.hasil_wawancara);
  const [catatan,setCatatan]=useState(c.catatan??''),[prodi,setProdi]=useState('');
  const [prodiTetap,setProdiTetap]=useState(''),[panel,setPanel]=useState<'wawancara'|'berkas'|'mundur'|null>(null);
  const [sibuk,setSibuk]=useOrbitBusy('Menyimpan seleksi KIP…'),[galat,setGalat]=useState('');
  const [alasanMundur,setAlasanMundur]=useState('');
  const nama=c.nama||'Nama belum tersedia';
  const detail=pemicuDetailCalon({
    id:c.id,nomor:c.nomor,nama,
    keterangan:c.id?undefined:'Data Kementerian belum cocok dengan pendaftaran PMB. Email, WhatsApp, dan pas foto calon belum tersedia.',
    tambahan:{
      ...(!c.id?{NIK:c.nik}:{}),'No. pendaftaran KIP':c.nomor_kip,'Kartu KIP':c.kartu_kip,
      Desil:c.desil,'Jenis KIP':c.jenis_kip==='reguler'?'Reguler':c.jenis_kip==='aspirasi'?'Aspirasi':null,
      'Pilihan 1 Web KIP':c.prodi_1,'Pilihan 2 Web KIP':c.prodi_2,
      'Prodi pencalonan':c.prodi_dicalonkan?namaProdi(c.prodi_dicalonkan):null,NIM:c.nim,
      'Alasan mundur':c.alasan_mundur??null,
    },
  },bukaDetail);
  const tujuan=c.prodi_dicalonkan?namaProdi(c.prodi_dicalonkan):'—';
  const labelAksi=(edit?'Simpan':'Edit')+' seleksi '+nama;
  const cocok=c.status_portal==='cocok'&&c.status_prodi==='cocok';
  const periksaProdi=c.status_portal==='cocok'&&!cocok;
  const statusCocok=cocok?'NIK dan kedua pilihan prodi cocok':c.status_portal==='belum_pmb'?'Belum cocok dengan data PMB':'Belum cocok di Kementerian';
  const tidakLolos=!!c.verifikasi_tarif_kip||c.hasil_pembiayaan==='tidak_lolos';
  const terkunci=tidakLolos||(!c.id&&c.status_portal==='periksa')||!!c.ditetapkan_pada||!!c.mundur_pada||c.pmb_mundur||(!!c.id&&!c.bisa_dicalonkan);
  const blokir=sibuk||terkunci;
  const sudahWawancara=c.hasil_wawancara!=='belum';
  const jadwalBerubah=!c.id&&jadwal!==keWib(c.jadwal_wawancara);
  const jadwalUlang=jadwalBerubah&&(!!c.jadwal_wawancara||sudahWawancara||!!c.catatan?.trim());
  const bolehCalon=cocok&&!!jenis&&nilai!==''&&hasil==='lulus'&&!blokir;
  const adaPerubahan=jenis!==(c.jenis_kip??'')||nilai!==String(c.nilai_tpa??'')||jadwal!==keWib(c.jadwal_wawancara)
    ||hasil!==c.hasil_wawancara||catatan!==(c.catatan??'')||!!prodi||!!prodiTetap;
  const keputusanKip=useTidakLolosKip({db,calon:c,edit,diblokir:sibuk||adaPerubahan||panel==='mundur',
    selesai:pesan=>{
      toast('sukses','Keputusan seleksi KIP disimpan.');
      setEdit(false);setPanel(null);selesai(false,pesan);
    }});
  const adaWawancara=sudahWawancara||!!c.riwayat_wawancara?.length;
  const isiWawancara=edit||!adaWawancara;
  function buka(target:typeof panel){setPanel(panel===target?null:target);setGalat('');}
  function simpan(mode:'baris'|'mundur'){
    if(blokir||!edit)return;
    if(mode==='baris'&&!adaPerubahan){setPanel(null);setEdit(false);return;}
    if(jadwalUlang&&!jadwal){setGalat('Pilih jadwal wawancara baru.');return;}
    if((prodi||prodiTetap)&&!jenis){setGalat('Pilih jenis KIP Reguler atau Aspirasi.');return;}
    if(nilai!==''&&(!Number.isFinite(Number(nilai))||Number(nilai)<0||Number(nilai)>999999.99)){
      setGalat('Periksa nilai TPA.');return;
    }
    if(panel==='wawancara'&&hasil==='belum'&&catatan.trim()!==''&&!jadwal){setGalat('Pilih hasil wawancara atau jadwalkan ulang bila penilaian belum selesai.');return;}
    if(!jadwalUlang&&['pending','tidak_lulus'].includes(hasil)&&catatan.trim().length<5){
      setGalat('Tulis alasan wawancara ulang atau tidak layak minimal 5 karakter.');return;
    }
    if(prodiTetap||mode==='mundur'){
      konfirmasi({nama,nomor:c.nomor,tujuan:prodiTetap?namaProdi(prodiTetap):tujuan,kodeProdi:prodiTetap||c.prodi_dicalonkan,jenis,mundur:mode==='mundur',alasan:alasanMundur.trim(),
        proses:()=>void kirim(mode)});
      return;
    }
    void kirim(mode);
  }
  async function kirim(mode:'baris'|'mundur'){
    const keputusan=mode==='baris'&&!!prodiTetap;
    setSibuk(true);setGalat('');
    try{
      const input={p_revisi:c.revisi,p_jenis:jenis||null,p_nilai:nilai===''?null:Number(nilai),
        p_jadwal:!jadwalBerubah?c.jadwal_wawancara:jadwal?jadwal+':00+07:00':null,
        p_hasil:jadwalUlang?'belum':hasil,p_catatan:mode==='mundur'?alasanMundur:jadwalUlang?'':catatan};
      const {error}=!c.id
        ?await db.rpc('simpan_penilaian_portal_kip',{...input,p_tahun:Number(tahun),p_nik:c.nik})
        :keputusan?await db.rpc('tetapkan_seleksi_kip_prodi',{...input,p_id:c.id,p_prodi:prodiTetap})
        :await db.rpc('simpan_penilaian_kip_pmb',{...input,p_id:c.id,p_prodi:mode==='baris'&&prodi?prodi:null,p_mundur:mode==='mundur'});
      if(error)throw Error(pesanPembiayaanKip(error.message));
      toast('sukses',keputusan?'Penerima KIP ditetapkan. Lanjutkan ke Terima di PMB.':
        mode==='mundur'?'Pengunduran diri dicatat.':prodi?'Pencalonan KIP disimpan.':'Data seleksi KIP disimpan.');
      setEdit(false);setPanel(null);selesai(keputusan);
    }catch(error){
      setGalat(error instanceof Error?error.message:'Perubahan belum tersimpan.');
      toast('galat','Periksa kembali data seleksi KIP.');
    }
    finally{setSibuk(false);}
  }
  return <>
    <tr data-sedang-edit={edit} {...detail.baris}>
      <td data-label="No. PMB">{c.nomor||'-'}</td>
      <th data-label="Nama calon" scope="row">
        <span className="kip-nama">
          {detail.nama}
          {periksaProdi?<button type="button" className="kip-periksa-prodi" disabled={sibuk||adaPerubahan}
            aria-label={'Periksa prodi '+nama} title={adaPerubahan?'Simpan penilaian terlebih dahulu':'Bandingkan pilihan dengan Web KIP'}
            onClick={()=>periksa(c)}><TriangleAlert size={16} aria-hidden="true"/></button>:
            c.status_portal!=='periksa'&&<CentangKip cocok={cocok} label={statusCocok}/>}
        </span>
        {periksaProdi&&edit&&<small>{adaPerubahan?'Simpan dulu, lalu periksa prodi.':'Klik tanda oranye untuk memeriksa prodi.'}</small>}
        {c.status_portal==='periksa'&&<small>Periksa NIK ganda</small>}
      </th>
      <td data-label="NIK">{c.nik||'—'}</td><td data-label="NIM">{c.nim||'—'}</td>
      <td data-label="Desil">{c.desil||'—'}</td><td data-label="Kartu KIP">{c.kartu_kip||'—'}</td>
      <td data-label="Jenis KIP">{!edit?(jenis==='reguler'?'Reguler':jenis==='aspirasi'?'Aspirasi':'—'):<select aria-label={'Jenis KIP '+nama} value={jenis} disabled={blokir} onChange={e=>{
        setJenis(e.target.value);if(!e.target.value){setProdi('');setProdiTetap('')}
      }}>
        <option value="">—</option><option value="aspirasi">Aspirasi</option><option value="reguler">Reguler</option>
      </select>}</td>
      <td data-label="TPA">{!edit?(c.nilai_tpa??'—'):<input aria-label={'Nilai TPA '+nama} type="number" min="0" max="999999.99" step=".01"
        value={nilai} disabled={blokir} onChange={e=>setNilai(e.target.value)}/>}</td>
      <td data-label="Wawancara">{sudahWawancara&&!jadwalUlang?'Sudah':'Belum'}</td>
      <td data-label="Pencalonan">{c.dicalonkan_pada?<><div>{tujuan}</div>
        {(c.mundur_pada||c.pmb_mundur)&&<small>Mundur</small>}</>:!edit?'—':
        <select aria-label={'Pencalonan '+nama} title={!jenis?'Pilih jenis KIP terlebih dahulu':prodi?namaProdi(prodi):'Pilih prodi tujuan'} disabled={!bolehCalon} value={prodi} onChange={e=>setProdi(e.target.value)}>
          <option value="">—</option>{cocok&&[c.web1,c.web2].filter((k):k is string=>!!k)
            .map(k=><option key={k} value={k}>{namaProdi(k)}</option>)}</select>}</td>
      <td data-label="Penetapan">{c.ditetapkan_pada?<>{tujuan}
        {!c.mundur_pada&&!c.pmb_mundur&&<AksiPenerimaanKip calon={c} konfirmasi={terima}/>}
      </>:tidakLolos?null:!edit?'—':<select aria-label={'Penetapan '+nama}
        title={!c.dicalonkan_pada?'Pilih prodi pencalonan terlebih dahulu.':!c.berkas_siap?'Periksa berkas pencalonan sebelum menetapkan.':'Pilih salah satu prodi Web KIP untuk penetapan.'}
        disabled={blokir||!jenis||!c.prodi_dicalonkan||!c.dicalonkan_pada||!c.berkas_siap||!cocok}
        value={prodiTetap} onChange={e=>setProdiTetap(e.target.value)}><option value="">—</option>
        {[...new Set([c.web1,c.web2].filter((k):k is string=>!!k))].map(k=><option key={k} value={k}>{namaProdi(k)}</option>)}</select>}
        {keputusanKip.status}
      </td>
      <td data-label="Aksi">
        <MenuAksi label={'Aksi '+nama} items={[
          !terkunci&&{label:edit?'Simpan seleksi':'Edit seleksi',ariaLabel:labelAksi,icon:edit?Save:Pencil,primary:edit,
            disabled:blokir||!!prodi&&!bolehCalon,onSelect:()=>{if(edit)simpan('baris');else setEdit(true)}},
          (adaWawancara||!terkunci)&&{
            label:panel==='wawancara'?'Tutup wawancara':isiWawancara?'Isi wawancara':'Lihat wawancara',
            icon:MessageSquareText,expanded:panel==='wawancara',disabled:sibuk,
            onSelect:()=>{if(isiWawancara)setEdit(true);buka('wawancara')}},
          !!c.dicalonkan_pada&&{label:panel==='berkas'?'Tutup berkas':'Berkas pencalonan',
            icon:Files,expanded:panel==='berkas',disabled:sibuk,onSelect:()=>buka('berkas')},
          keputusanKip.aksi&&{...keputusanKip.aksi,icon:keputusanKip.aksi.danger?CircleX:ReceiptText,primary:!keputusanKip.aksi.danger},
          edit&&!!c.dicalonkan_pada&&!terkunci&&{label:panel==='mundur'?'Tutup pengunduran diri':'Catat pengunduran diri',
            icon:UserMinus,danger:true,expanded:panel==='mundur',disabled:sibuk,onSelect:()=>buka('mundur')},
        ]}/>
        {keputusanKip.dialog}
      </td>
    </tr>
    {(panel||galat)&&<tr><td colSpan={12} className="portal-table-wide">
      {galat&&<p role="alert" className="v2-error">{galat}</p>}
      {panel==='wawancara'&&<fieldset className="v2-form kip-wawancara" disabled={!edit||blokir}><legend>Wawancara · {nama}</legend>
        <label>Jadwal wawancara (WIB)<input type="datetime-local" disabled={!!c.id} value={jadwal} onChange={e=>setJadwal(e.target.value)}/>
          {c.id&&!c.dicalonkan_pada&&<small>Atur di tab Penjadwalan.</small>}</label>
        <label>Hasil wawancara<select value={jadwalUlang?'belum':hasil} disabled={!!c.dicalonkan_pada||jadwalUlang} onChange={e=>setHasil(e.target.value)}>
          {Object.entries(hasilWawancara).map(([kode,label])=><option key={kode} value={kode}>{label}</option>)}</select></label>
        <label className="kip-catatan">Catatan wawancara<textarea rows={3} maxLength={1000} disabled={jadwalUlang} value={jadwalUlang?'':catatan} onChange={e=>setCatatan(e.target.value)}/></label>
        {jadwalUlang&&<p className="v2-note" role="status">Hasil dan catatan lama masuk riwayat. Isi hasil baru setelah jadwal disimpan.</p>}
        {!!c.riwayat_wawancara?.length&&<details><summary>Riwayat wawancara ({c.riwayat_wawancara.length})</summary>
          {c.riwayat_wawancara.map(r=><p key={r.dicatat_pada}>
            {r.jadwal_lama?keWib(r.jadwal_lama).replace('T',' ')+' WIB':'Tanpa jadwal'} · {hasilWawancara[r.hasil_lama as keyof typeof hasilWawancara]??'Belum wawancara'}
            {r.catatan_lama&&<> · {r.catatan_lama}</>}
          </p>)}
        </details>}
      </fieldset>}
      {panel==='berkas'&&c.id&&<BerkasTahap3Admin db={db} id={c.id} kip bisaPeriksa={!terkunci} onChange={selesai}/>}
      {panel==='mundur'&&<><label>Alasan mundur<textarea value={alasanMundur} maxLength={1000} onChange={e=>setAlasanMundur(e.target.value)}/></label>
        <button className="v2-danger" type="button" disabled={blokir||alasanMundur.trim().length<3} onClick={()=>void simpan('mundur')}>Catat mundur</button></>}
    </td></tr>}
  </>;
}

