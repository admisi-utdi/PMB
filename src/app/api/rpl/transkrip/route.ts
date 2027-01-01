import {session} from '@/lib/server/pmb-auth';
import {logoUtdi1bPngBase64} from '@/lib/logo-utdi-1b';
import {buatTranskripRplPdf, type RplTranscriptData} from '@/lib/rpl/transcript';

export const runtime = 'nodejs';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validasi(data: unknown): RplTranscriptData | null {
  if (!data || typeof data !== 'object') return null;
  const row = data as Record<string, unknown>;
  if (typeof row.nomorPendaftaran !== 'string' || typeof row.namaCalon !== 'string' ||
      typeof row.prodi !== 'string' || typeof row.periode !== 'string' ||
      typeof row.versi !== 'number' || typeof row.sksDasar !== 'number' ||
      typeof row.diterbitkanPada !== 'string' || !Array.isArray(row.mataKuliah)) return null;
  const tanggal = new Date(row.diterbitkanPada);
  if (Number.isNaN(tanggal.getTime())) return null;
  for (const mk of row.mataKuliah) {
    if (!mk || typeof mk !== 'object' || typeof mk.kode !== 'string' ||
        typeof mk.nama !== 'string' || typeof mk.sks !== 'number' ||
        ![null, 'transfer', 'perolehan'].includes(mk.jenis) ||
        ![null, 'string'].includes(mk.bukti === null ? null : typeof mk.bukti) ||
        ![null, 'string'].includes(mk.nilai === null ? null : typeof mk.nilai) ||
        ![null, 'number'].includes(mk.bobot === null ? null : typeof mk.bobot)) return null;
  }
  return {...row, diterbitkanPada: tanggal} as RplTranscriptData;
}

export async function GET(request: Request) {
  const s = await session(request);
  if (!s) return Response.json({pesan: 'Silakan masuk kembali.'}, {status: 401});
  const id = new URL(request.url).searchParams.get('asesmen');
  if (!id || !uuid.test(id)) return Response.json({pesan: 'ID asesmen tidak valid.'}, {status: 400});
  const {data, error} = await s.db.rpc('rpl_data_transkrip', {p_asesmen: id});
  if (error || !data) return Response.json({pesan: 'Transkrip belum tersedia.'}, {status: 404});
  const isi = validasi(data);
  if (!isi) return Response.json({pesan: 'Data transkrip belum lengkap.'}, {status: 409});
  try {
    const urlHasil=new URL('/rpl/hasil',process.env.NEXT_PUBLIC_SITE_URL??'https://pmb-xi.vercel.app');
    urlHasil.searchParams.set('asesmen',id);
    const pdf = await buatTranskripRplPdf(isi,urlHasil.toString(),Buffer.from(logoUtdi1bPngBase64,'base64'));
    return new Response(Buffer.from(pdf), {headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="rpl-${encodeURIComponent(isi.nomorPendaftaran)}-v${isi.versi}.pdf"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    }});
  } catch {
    return Response.json({pesan: 'Transkrip belum dapat dibuat.'}, {status: 409});
  }
}
