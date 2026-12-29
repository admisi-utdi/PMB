import {NextResponse} from 'next/server';
import {session} from '@/lib/server/pmb-auth';
import {bacaForm, gagalAman} from '@/lib/server/request-security';
import {bacaEksporKip} from '@/lib/server/ekspor-kip';

export const runtime='nodejs';

export async function POST(request:Request) {
  const s=await session(request);
  if(!s)return NextResponse.json({pesan:'Silakan masuk kembali.'},{status:401});
  const izin=await s.db.rpc('admin_pmb');
  if(izin.data!==true)return NextResponse.json({pesan:'Impor KIP hanya untuk Admin aktif.'},{status:403});
  try {
    const form=await bacaForm(request);
    const file=form.get('file'), tahun=form.get('tahun'), tindakan=form.get('tindakan');
    if(!(file instanceof File)||file.size<1||file.size>3_500_000||typeof tahun!=='string'||!/^20[0-9]{2}$/.test(tahun)||
       (tindakan!=='pratinjau'&&tindakan!=='simpan')) {
      return NextResponse.json({pesan:'Pilih tahun akademik dan berkas XLSX/CSV maksimal 3,5 MB.'},{status:400});
    }
    let baris;
    try {
      baris=await bacaEksporKip(Buffer.from(await file.arrayBuffer()),file.name);
    } catch {
      return NextResponse.json({pesan:'Ekspor tidak terbaca. Gunakan XLSX/CSV dengan kolom NIK dan No. Pendaftaran di 10 baris pertama, maksimal 5.000 baris.'},{status:400});
    }
    if(!baris.length)return NextResponse.json({pesan:'Tidak ada baris data pada ekspor.'},{status:400});
    const {data,error}=await s.db.rpc('impor_portal_kip_pmb',{p_tahun:Number(tahun),p_baris:baris,p_simpan:tindakan==='simpan'});
    if(error)return gagalAman(error,'impor_kip_gagal');
    return NextResponse.json(data,{headers:{'Cache-Control':'private, no-store'}});
  } catch(error) {
    return gagalAman(error,'impor_kip_gagal');
  }
}
