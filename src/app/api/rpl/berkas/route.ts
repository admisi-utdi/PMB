import {NextResponse} from 'next/server';
import {adminDb, session} from '@/lib/server/pmb-auth';
import {bacaForm, kuotaUnggah, gagalAman} from '@/lib/server/request-security';
import {periksaBerkas, pesanBerkasTidakValid} from '@/lib/server/validasi-berkas';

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
    lokasi = `${s.user.id}/rpl/${pengajuan}/${crypto.randomUUID()}.${ekstensi[file.type]}`;
    const {error: galatSimpan} = await adminDb().storage.from('berkas-pmb').upload(lokasi, bytes,
      {contentType: file.type, upsert: false});
    if (galatSimpan) throw new Error('Penyimpanan berkas gagal.');
    const {data: id, error: galatCatat} = await s.db.rpc('rpl_catat_berkas', {
      p_pengajuan: pengajuan, p_jenis: jenis, p_kategori: kategori,
      p_lokasi: lokasi, p_nama: file.name.slice(0, 180),
    });
    if (galatCatat) throw galatCatat;
    return NextResponse.json({id}, {headers: {'Cache-Control': 'no-store'}});
  } catch (error) {
    if (lokasi) await adminDb().storage.from('berkas-pmb').remove([lokasi]).catch(() => undefined);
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
  const file = await adminDb().storage.from('berkas-pmb').download(data.lokasi);
  if (file.error || !file.data) return NextResponse.json({pesan: 'Berkas belum dapat diunduh.'}, {status: 502});
  const ext = String(data.lokasi).split('.').at(-1);
  const mime = ext === 'pdf' ? 'application/pdf' : ext === 'jpg' ? 'image/jpeg' : 'image/png';
  return new Response(file.data, {headers: {'Content-Type': mime,
    'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(data.nama)}`,
    'Cache-Control': 'private, no-store'}});
}
