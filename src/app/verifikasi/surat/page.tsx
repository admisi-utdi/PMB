import Link from 'next/link';
import {adminDb} from '@/lib/server/pmb-auth';
import {formatTanggalId} from '@/lib/format-tanggal-id';
import {biayaDaftarLunasUntukSurat} from '@/lib/server/syarat-surat-penerimaan';

export const dynamic = 'force-dynamic';

export default async function Page({searchParams}:{searchParams:Promise<{token?:string}>}) {
 const {token} = await searchParams;
 const validToken = typeof token === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token);
 if (!validToken) return <HasilSurat valid={false}/>;
 const db = adminDb();
 const {data:surat} = await db.from('surat_penerimaan_pmb')
  .select('pendaftaran_id,id_drive,revisi_diminta,revisi_terbit')
  .eq('verifikasi_token',token).maybeSingle();
 if (!surat?.id_drive||surat.revisi_diminta>surat.revisi_terbit) return <HasilSurat valid={false}/>;
 const {data:pendaftaran} = await db.from('pendaftaran')
  .select('nomor,nama,kode_prodi,status,diterima_pada,mundur_pada')
  .eq('id',surat.pendaftaran_id).maybeSingle();
 if (!pendaftaran) return <HasilSurat valid={false}/>;
 const lunas=await biayaDaftarLunasUntukSurat(surat.pendaftaran_id).catch(()=>false);
 const {data:prodi} = await db.from('program_studi').select('nama').eq('kode',pendaftaran.kode_prodi).maybeSingle();
 return <HasilSurat valid={pendaftaran.status==='diterima'&&!pendaftaran.mundur_pada&&lunas} nomor={pendaftaran.nomor} nama={pendaftaran.nama} prodi={prodi?.nama??pendaftaran.kode_prodi} tanggal={pendaftaran.diterima_pada} status={pendaftaran.mundur_pada?'mundur':pendaftaran.status}/>;
}

function HasilSurat({valid,nomor,nama,prodi,tanggal,status}:{valid:boolean;nomor?:string;nama?:string;prodi?:string;tanggal?:string|null;status?:string}) {
 return <main className="verifikasi-surat-page">
  <section className="verifikasi-surat-card">
   <span className="verifikasi-surat-brand">UTDI · Penerimaan Mahasiswa Baru</span>
   <span className={`verifikasi-surat-badge ${valid?'sah':'tidak-sah'}`}>{valid?'Status surat sah':'Surat tidak dapat diverifikasi'}</span>
   <h1>Validasi surat penerimaan</h1>
   {nomor?<><p>Data berikut menunjukkan status pendaftaran saat halaman ini dibuka.</p><dl><div><dt>Nomor pendaftaran</dt><dd>{nomor}</dd></div><div><dt>Nama</dt><dd>{nama}</dd></div><div><dt>Program studi</dt><dd>{prodi}</dd></div><div><dt>Tanggal keputusan</dt><dd>{formatTanggalId(tanggal)}</dd></div><div><dt>Status saat ini</dt><dd>{status}</dd></div></dl></>:<p>Kode verifikasi tidak ditemukan atau surat belum tersedia. Periksa kembali QR pada surat resmi PMB UTDI.</p>}
   <Link href="/">Kembali ke PMB UTDI</Link>
  </section>
 </main>;
}
