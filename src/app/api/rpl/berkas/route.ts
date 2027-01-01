import {NextResponse} from 'next/server';
import {adminDb, session} from '@/lib/server/pmb-auth';
import {bacaForm, kuotaUnggah, gagalAman} from '@/lib/server/request-security';
import {periksaBerkas, pesanBerkasTidakValid} from '@/lib/server/validasi-berkas';

import {unggahDrive,ambilDrive,hapusDrive,namaDriveAman} from '@/lib/server/drive';
import {pastikanFolderCalon} from '@/lib/server/folder-calon';

export const runtime = 'nodejs';
const ekstensi: Record<string, string> = {'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png'};
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

export async function POST(request: Request) {
  const s = await session(request);
  if (!s) return NextResponse.json({pesan: 'Silakan masuk kembali.'}, {status: 401});
  let lokasi: string | null = null;
  try {
    const form = await bacaForm(request);
    const file = form.get('berkas');
    const pengajuan = form.get('pengajuan');
    const jenis = form.get('jenis');
    const kategori = form.get('kategori');
    if (!(file instanceof File) || typeof pengajuan !== 'string' || !uuid.test(pengajuan) ||
      typeof jenis !== 'string' || !/^(a1_(ijazah|pindah|pengunduran_diri)|a([2-9]|1[0-6])|bukti_tambahan(?:_2)?)$/.test(jenis) ||
      (jenis.startsWith('bukti_tambahan') !== (kategori === 'susulan')) ||
      (kategori !== 'awal' && kategori !== 'susulan') || !ekstensi[file.type] || file.size < 1 || file.size > 6_291_456) {
      return NextResponse.json({pesan: 'Jenis, format, atau ukuran berkas tidak sesuai.'}, {status: 400});
    }
    const {data: pengguna} = await s.db.from('pengguna').select('peran,aktif').eq('id', s.user.id).single();
    if (pengguna?.peran !== 'calon' || !pengguna.aktif) return NextResponse.json({pesan: 'Akses ditolak.'}, {status: 403});
    const {data: detail, error: galatDetail} = await s.db.rpc('rpl_detail_pengajuan', {p_pengajuan: pengajuan});
    if (galatDetail || !detail || !['menunggu_berkas', 'revisi_berkas', 'peninjauan'].includes(detail.status))
      return NextResponse.json({pesan: 'Tahap unggah berkas belum tersedia.'}, {status: 409});
    const {data: aturan} = await s.db.rpc('rpl_daftar_syarat_berkas');
    const syarat = (Array.isArray(aturan) ? aturan : []).find(item => item.kode === jenis);
    if (!syarat?.aktif || !syarat.format_berkas?.includes(file.type))
      return NextResponse.json({pesan: 'Format berkas tidak sesuai aturan RPL.'}, {status: 400});
    await kuotaUnggah(s.user.id, file.size);
    let bytes: Uint8Array;
    try { bytes = await periksaBerkas(new Uint8Array(await file.arrayBuffer()), file.type); }
    catch (error) { return NextResponse.json({pesan: pesanBerkasTidakValid(error, file.type)}, {status: 400}); }
    const {data:calon}=await s.db.rpc('rpl_daftar_pengajuan').eq('id',pengajuan).maybeSingle<{pendaftaran_id:string}>();
    if(!calon)return NextResponse.json({pesan:'Pengajuan tidak tersedia.'},{status:404});
    const folder=await pastikanFolderCalon(calon.pendaftaran_id);
    const versi=1+Math.max(0,...detail.berkas.filter((b:{jenis:string;kategori:string})=>b.jenis===jenis&&b.kategori===kategori).map((b:{versi:number})=>b.versi));
    const nama=folder.nomor+' - '+namaDriveAman(syarat.nama)+' - v'+versi+'.'+ekstensi[file.type];
    lokasi=await unggahDrive(bytes,nama,file.type,folder.id);
    const {data:id,error}=await adminDb().rpc('rpl_catat_drive',{p_pemilik:s.user.id,p_versi:versi,p_pengajuan:pengajuan,p_jenis:jenis,p_kategori:kategori,p_lokasi:'drive:'+lokasi,p_nama:nama});
    if(error){if(error.code==='P0001')await hapusDrive(lokasi);throw error}
    return NextResponse.json({id}, {headers: {'Cache-Control': 'no-store'}});
  } catch (error) {

    return gagalAman(error, 'rpl_upload_failed');
  }
}

export async function GET(request: Request) {
  const s = await session(request);
  if (!s) return NextResponse.json({pesan: 'Silakan masuk kembali.'}, {status: 401});
  const id = new URL(request.url).searchParams.get('id');
  if (!id || !uuid.test(id)) return NextResponse.json({pesan: 'ID berkas tidak valid.'}, {status: 400});
  const {data, error} = await s.db.rpc('rpl_akses_berkas', {p_berkas: id});
  if (error || !data?.lokasi || !data?.nama) return NextResponse.json({pesan: 'Berkas tidak tersedia.'}, {status: 404});
  if(data.lokasi.startsWith('drive:')){
    const file=await ambilDrive(data.lokasi.slice(6));
    return new Response(Buffer.from(file.bytes),{headers:{'Content-Type':file.mime,'Cache-Control':'private, no-store','Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(data.nama)}`}});
  }
  const file = await adminDb().storage.from('berkas-pmb').download(data.lokasi);
  if (file.error || !file.data) return NextResponse.json({pesan: 'Berkas belum dapat diunduh.'}, {status: 502});
  const ext = String(data.lokasi).split('.').at(-1);
  const mime = ext === 'pdf' ? 'application/pdf' : ext === 'jpg' ? 'image/jpeg' : 'image/png';
  return new Response(file.data, {headers: {'Content-Type': mime,
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(data.nama)}`,
    'Cache-Control': 'private, no-store'}});
}
