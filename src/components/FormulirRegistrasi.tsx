'use client';
import {useOrbitBusy} from '@/components/OrbitDot';
import {useEffect,useMemo,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {createPmbClient} from '@/lib/supabase';
import {useAkunPortal} from './PortalShell';
import {PilihanWilayah} from './PilihanWilayah';

type Pendaftaran={id:string;nomor:string;nama:string;asal_sekolah:string;kode_prodi:string;status:string};
type KontakKip={nama_ayah:string;nama_ibu_kandung:string;telepon_seluler_ayah:string;whatsapp_ayah:string;telepon_seluler_ibu:string;whatsapp_ibu:string};
type Kolom={key:string;label:string;type?:string;hint?:string};
const orangTua:Kolom[]=[
 {key:'nama',label:'Nama lengkap'},
 {key:'telepon',label:'Nomor telepon/WhatsApp',type:'tel'},
 {key:'pekerjaan',label:'Pekerjaan'},
 {key:'penghasilan',label:'Penghasilan per bulan (Rp)',type:'number'},
 {key:'alamat',label:'Alamat jalan dan nomor rumah'},
];
const pendidikan:Kolom[]=[
 {key:'jenis_pendidikan',label:'Jenjang pendidikan terakhir'},
 {key:'nama_institusi',label:'Nama SMA/SMK/MA atau perguruan tinggi'},
 {key:'jurusan_atau_prodi',label:'Jurusan atau program studi'},
 {key:'nomor_ijazah',label:'Nomor ijazah terakhir',hint:'Jika ijazah belum terbit, bagian ini dapat dilengkapi kemudian.'},
 {key:'tahun_lulus',label:'Tahun lulus',type:'number'},
];

export function FormulirRegistrasi(){
 const db=useMemo(()=>createPmbClient(),[]),akun=useAkunPortal();
 const [daftar,setDaftar]=useState<Pendaftaran[]>([]),[pilih,setPilih]=useState(''),[form,setForm]=useState<Record<string,string>>({});
 const [kontakKip,setKontakKip]=useState<KontakKip|null>(null);
 const [muat,setMuat]=useState(true),[bolehIsi,setBolehIsi]=useState(false),[sibuk,setSibuk]=useOrbitBusy('Menyimpan data registrasi…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 const terpilih=daftar.find(p=>p.id===pilih);
 useEffect(()=>{if(!akun?.id)return;let hidup=true;void db.from('pendaftaran').select('id,nomor,nama,asal_sekolah,kode_prodi,status').eq('pengguna_id',akun.id).order('dikirim_pada',{ascending:false}).then(({data,error})=>{if(!hidup)return;if(error)setGalat(error.message);else{const rows=(data??[]) as Pendaftaran[];setDaftar(rows);setPilih(rows.find(p=>p.status==='diterima')?.id??'')}setMuat(false)});return()=>{hidup=false}},[akun?.id,db]);
 useEffect(()=>{if(!pilih)return;let hidup=true;setMuat(true);setBolehIsi(false);void Promise.all([db.from('registrasi_lanjutan').select('*').eq('pendaftaran_id',pilih).maybeSingle(),db.from('tagihan').select('nominal,status,pembayar').eq('pendaftaran_id',pilih).eq('jenis','kuliah_pertama'),db.from('data_kip_pendaftaran').select('nama_ayah,nama_ibu_kandung,telepon_seluler_ayah,whatsapp_ayah,telepon_seluler_ibu,whatsapp_ibu').eq('pendaftaran_id',pilih).maybeSingle(),db.from('data_awal_pendaftaran').select('jurusan_sekolah').eq('pendaftaran_id',pilih).maybeSingle()]).then(([registrasi,tagihan,kip,awal])=>{if(!hidup)return;if(registrasi.error||tagihan.error||kip.error||awal.error)setGalat(registrasi.error?.message??tagihan.error?.message??kip.error?.message??awal.error?.message??'Data registrasi belum dapat dibaca.');else{const entries=Object.entries(registrasi.data??{}).map(([k,v])=>[k,v==null?'':String(v)]);const initial=Object.fromEntries(entries) as Record<string,string>;const k=kip.data as KontakKip|null;setKontakKip(k);setForm({...initial,nama_ayah:initial.nama_ayah||k?.nama_ayah||'',nama_ibu:initial.nama_ibu||k?.nama_ibu_kandung||'',telepon_ayah:initial.telepon_ayah||k?.whatsapp_ayah||k?.telepon_seluler_ayah||'',telepon_ibu:initial.telepon_ibu||k?.whatsapp_ibu||k?.telepon_seluler_ibu||'',nama_institusi:initial.nama_institusi||daftar.find(p=>p.id===pilih)?.asal_sekolah||'',jurusan_atau_prodi:initial.jurusan_atau_prodi||awal.data?.jurusan_sekolah||''});setBolehIsi(!(tagihan.data??[]).some(t=>t.pembayar==='calon'&&t.nominal>0&&t.status!=='lunas'))}setMuat(false)});return()=>{hidup=false}},[db,pilih,daftar]);
 function ubah(key:string,value:string){setForm(before=>({...before,[key]:value}));setPesan('')}
 function alamatOrangTua(suffix:'ayah'|'ibu'){return <PilihanWilayah id={`alamat-${suffix}`} nilai={{provinsi:form[`provinsi_${suffix}`]??'',kabupaten:form[`kabupaten_${suffix}`]??'',kecamatan:form[`kecamatan_${suffix}`]??'',desa_kelurahan:form[`desa_kelurahan_${suffix}`]??''}} ubah={(t,nama)=>ubah(`${t}_${suffix}`,nama)}/>}
 function field(k:Kolom,suffix=''){const key=suffix?`${k.key}_${suffix}`:k.key;return <label key={key}>{k.label}<input type={k.type??'text'} min={k.type==='number'?'0':undefined} max={key==='jumlah_saudara_kandung'?'30':key==='tahun_lulus'?String(new Date().getFullYear()+1):undefined} inputMode={k.type==='number'?'numeric':undefined} value={form[key]??''} onChange={e=>ubah(key,e.target.value)}/>{k.hint&&<small>{k.hint}</small>}</label>}
 async function simpan(e:FormEvent<HTMLFormElement>){e.preventDefault();if(!terpilih)return;setSibuk(true);setGalat('');setPesan('');try{const data=Object.fromEntries(Object.entries(form).filter(([k])=>k!=='pendaftaran_id'&&k!=='diperbarui_pada').map(([k,v])=>[k,v.trim()]));const {error}=await db.rpc('simpan_registrasi_lanjutan',{p_pendaftaran:terpilih.id,p_data:data});if(error)throw error;setPesan('Data registrasi tersimpan. Anda dapat memperbaikinya sebelum pemeriksaan akhir.')}catch(e){setGalat(e instanceof Error?e.message:'Data belum tersimpan.')}finally{setSibuk(false)}}
 return <main className="v2-main"><h1>Data registrasi · Tahap 3</h1><section className="v2-panel registrasi-lanjutan"><p>Lengkapi data keluarga dan pendidikan setelah diterima dan pembayaran awal dikonfirmasi Keuangan UTDI. Data ini diperiksa sebelum NIM ditetapkan.</p>{galat&&<p className="v2-error" role="alert">{galat}</p>}{pesan&&<p className="v2-success" role="status">{pesan}</p>}{muat?<p>Memuat data…</p>:!terpilih?<p>Formulir Tahap 3 tersedia setelah pendaftaran dinyatakan diterima. <Link href="/calon/status">Lihat status pendaftaran</Link>.</p>:<>{daftar.filter(p=>p.status==='diterima').length>1&&<label>Pendaftaran<select value={pilih} onChange={e=>setPilih(e.target.value)}>{daftar.filter(p=>p.status==='diterima').map(p=><option key={p.id} value={p.id}>{p.nomor} · {p.nama}</option>)}</select></label>}<p><b>{terpilih.nomor}</b> · {terpilih.nama}</p>{kontakKip&&<div className="v2-note"><strong>Kontak KIP dari Tahap 2</strong><p>Ibu: seluler {kontakKip.telepon_seluler_ibu||'—'} · WhatsApp {kontakKip.whatsapp_ibu||'—'}</p><p>Ayah: seluler {kontakKip.telepon_seluler_ayah||'—'} · WhatsApp {kontakKip.whatsapp_ayah||'—'}</p><small>Nama dan kontak utama telah disalin ke isian registrasi di bawah. Periksa kembali sebelum menyimpan.</small></div>}{!bolehIsi?<p className="v2-note">Data Tahap 3 dibuka setelah tagihan kuliah pertama yang menjadi tanggunganmu dikonfirmasi lunas oleh Keuangan. <Link href="/calon/tagihan">Periksa tagihan</Link>.</p>:<form onSubmit={e=>void simpan(e)}><p className="v2-note">Untuk alamat orang tua, pilih provinsi dahulu, lalu kabupaten/kota, kecamatan, dan desa/kelurahan. Pilihan berikutnya mengikuti wilayah yang dipilih.</p><fieldset><legend>Data ayah</legend><div className="registrasi-grid">{orangTua.map(k=>field(k,'ayah'))}{alamatOrangTua('ayah')}</div></fieldset><fieldset><legend>Data ibu</legend><div className="registrasi-grid">{orangTua.map(k=>field(k,'ibu'))}{alamatOrangTua('ibu')}</div></fieldset><fieldset><legend>Keluarga dan pendidikan terakhir</legend><div className="registrasi-grid"><label>Jumlah saudara kandung<input type="number" min="0" max="30" value={form.jumlah_saudara_kandung??''} onChange={e=>ubah('jumlah_saudara_kandung',e.target.value)}/></label>{pendidikan.map(k=>field(k))}</div></fieldset><div className="registrasi-actions"><button type="submit" className="v2-primary" disabled={sibuk}>{sibuk?'Menyimpan…':'Simpan data registrasi'}</button><small>Data boleh dilengkapi bertahap. NIM tidak diterbitkan otomatis dari formulir ini.</small></div></form>}</>}</section></main>;
}

