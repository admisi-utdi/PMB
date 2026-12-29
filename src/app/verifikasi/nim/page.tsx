import Link from 'next/link';
import {adminDb} from '@/lib/server/pmb-auth';

export const dynamic='force-dynamic';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({searchParams}:{searchParams:Promise<{token?:string}>}){
 const {token}=await searchParams;
 if(!token||!uuid.test(token))return <Hasil sah={false}/>;
 const db=adminDb();
 const {data:n}=await db.from('penerbitan_nim_pmb').select('pendaftaran_id,nim,status_nim,id_drive,perlu_pdf_ulang').eq('verifikasi_token',token).maybeSingle();
 if(!n)return <Hasil sah={false}/>;
 const {data:p}=await db.from('pendaftaran').select('nomor,nama,kode_prodi,mundur_pada').eq('id',n.pendaftaran_id).maybeSingle();
 const {data:prodi}=p?await db.from('program_studi').select('nama,jenjang').eq('kode',p.kode_prodi).maybeSingle():{data:null};
 return <Hasil sah={n.status_nim==='berlaku'&&!n.perlu_pdf_ulang&&!!n.id_drive&&!p?.mundur_pada} nomor={p?.nomor} nama={p?.nama} nim={n.nim} prodi={prodi?`${prodi.nama} - ${prodi.jenjang}`:p?.kode_prodi}/>;
}

function Hasil({sah,nomor,nama,nim,prodi}:{sah:boolean;nomor?:string;nama?:string;nim?:string;prodi?:string}){
 return <main className="verifikasi-surat-page"><section className="verifikasi-surat-card">
  <span className="verifikasi-surat-brand">UTDI · Penerimaan Mahasiswa Baru</span>
  <span className={`verifikasi-surat-badge ${sah?'sah':'tidak-sah'}`}>{sah?'NIM masih berlaku':'Bukti NIM tidak berlaku'}</span>
  <h1>Validasi NIM</h1><p>Status ini diambil langsung dari sistem PMB UTDI saat halaman dibuka.</p>
  {nomor&&<dl><div><dt>Nomor pendaftaran</dt><dd>{nomor}</dd></div><div><dt>Nama</dt><dd>{nama}</dd></div><div><dt>Program studi</dt><dd>{prodi}</dd></div><div><dt>NIM pada dokumen</dt><dd>{nim}</dd></div></dl>}
  {!sah&&<p>Nomor pada bukti lama mungkin telah dilepas dan dapat diberikan kepada pendaftar lain. Hubungi Admisi UTDI jika perlu penjelasan.</p>}
  <Link href="/">Kembali ke PMB UTDI</Link>
 </section></main>;
}
