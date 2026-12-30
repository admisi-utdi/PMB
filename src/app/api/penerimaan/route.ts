import {galatPublik} from '@/lib/server/request-security';
import {bacaJson} from '@/lib/server/request-security';
import {NextResponse} from 'next/server';
import {petugas,session} from '@/lib/server/pmb-auth';
import {ambilDrive} from '@/lib/server/drive';
import {prosesSuratPenerimaan} from '@/lib/server/proses-surat';
import {biayaDaftarLunasUntukSurat} from '@/lib/server/syarat-surat-penerimaan';

export const runtime='nodejs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request:Request){
 const s=await petugas(request);if(!s)return NextResponse.json({pesan:'Hanya petugas PMB.'},{status:403});
 const body=await bacaJson(request).catch(()=>null);const id=body?.pendaftaran_id;
 if(typeof id!=='string'||!uuid.test(id))return NextResponse.json({pesan:'ID pendaftaran tidak valid.'},{status:400});
 const mode=body?.konfirmasi_belum_terkirim===true?'konfirmasi_belum_terkirim':'manual';
 try{return NextResponse.json(await prosesSuratPenerimaan(id,body?.perbarui_pdf===true,mode))}
 catch(error){const pesan=galatPublik('acceptance_letter_failed');return NextResponse.json({pesan},{status:pesan.includes('menunggu pelunasan')?409:503})}
}

export async function GET(request:Request){
 const s=await session(request);if(!s)return NextResponse.json({pesan:'Silakan masuk kembali.'},{status:401});
 const id=new URL(request.url).searchParams.get('pendaftaran_id');
 if(!id||!uuid.test(id))return NextResponse.json({pesan:'ID pendaftaran tidak valid.'},{status:400});
 const {data:pendaftaran,error:statusError}=await s.db.from('pendaftaran').select('status,mundur_pada').eq('id',id).maybeSingle();
 if(statusError||!pendaftaran||pendaftaran.status!=='diterima'||pendaftaran.mundur_pada)return NextResponse.json({pesan:'Surat penerimaan tidak berlaku.'},{status:404});
 const {data,error}=await s.db.from('surat_penerimaan_pmb').select('id_drive,nama_berkas,revisi_diminta,revisi_terbit').eq('pendaftaran_id',id).single();
 if(data&&data.revisi_diminta>data.revisi_terbit)return NextResponse.json({pesan:'Surat sedang diterbitkan ulang setelah koreksi Admin. Coba kembali sebentar lagi.'},{status:409});
 if(error||!data?.id_drive)return NextResponse.json({pesan:'Surat belum tersedia.'},{status:404});
 try{if(!await biayaDaftarLunasUntukSurat(id))return NextResponse.json({pesan:'Surat penerimaan menunggu pelunasan biaya daftar.'},{status:409})}
 catch{return NextResponse.json({pesan:'Status biaya daftar belum dapat diperiksa.'},{status:503})}
 try{const result=await ambilDrive(data.id_drive,true);return new Response(Buffer.from(result.bytes),{headers:{'Content-Type':'application/pdf','Content-Disposition':`attachment; filename*=UTF-8''${encodeURIComponent(result.nama??data.nama_berkas??'Surat Penerimaan PMB UTDI.pdf')}`,'Cache-Control':'private, no-store'}})}
 catch{return NextResponse.json({pesan:'Surat belum dapat diunduh.'},{status:502})}
}
