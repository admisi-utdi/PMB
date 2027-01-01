import {NextResponse} from 'next/server';
import {adminDb, session} from '@/lib/server/pmb-auth';
import {ambilDrive} from '@/lib/server/drive';

import {labelBerkasPendaftaran,namaBerkasPendaftaran,ekstensiPendaftaran} from '@/lib/nama-berkas-pendaftaran';

type Berkas = {id:string; jenis:string; kategori:string; nama:string; versi:number; status:string; catatan:string|null};
const gagal=(status:number)=>NextResponse.json({pesan:'Dokumen belum dapat dibuka.'},{status});

export async function GET(request:Request){
  const s=await session(request);
  if(!s)return gagal(401);
  const params=new URL(request.url).searchParams;
  const id=params.get('pengajuan');
  const {data:profil}=await s.db.from('pengguna').select('peran').eq('id',s.user.id).single();
  if(!id||!profil||!['kaprodi','admin','calon','pengelola_rpl'].includes(profil.peran))return gagal(403);
  const pengajuan=s.db.rpc('rpl_daftar_pengajuan').eq('id',id);
  const {data:calon}=await (profil.peran==='kaprodi'?pengajuan.in('status',['asesmen','hasil_kaprodi','hasil_admisi','menunggu_tanggapan','peninjauan','disetujui','tagihan_registrasi','lunas','nim_terbit']):pengajuan).maybeSingle<{pendaftaran_id:string;nomor:string}>();
  if(!calon?.pendaftaran_id)return gagal(404);
  const db=adminDb();
  const awal=db.from('berkas_pendaftaran').select('id,jenis,nama_asli,lokasi_berkas').eq('pendaftaran_id',calon.pendaftaran_id);
  const snapshot=await db.from('data_awal_pendaftaran').select('persyaratan_saat_daftar').eq('pendaftaran_id',calon.pendaftaran_id).maybeSingle();
  if(snapshot.error)return gagal(502);
  const syarat=(snapshot.data?.persyaratan_saat_daftar??[]) as {jenis:string;nama:string}[];
  if(profil.peran==='pengelola_rpl')awal.in('jenis',syarat.map(item=>item.jenis));
  const file=params.get('berkas');
  if(file){
    const {data:b}=await awal.eq('id',file).maybeSingle();
    if(!b)return gagal(404);
    try{
      const drive=b.lokasi_berkas.split('/drive/')[1];
      const blob=drive?await ambilDrive(drive).then(r=>new Blob([Buffer.from(r.bytes)],{type:r.mime})):
        (await db.storage.from('berkas-pmb').download(b.lokasi_berkas)).data;
      if(!blob)return gagal(404);
      return new Response(blob,{headers:{'Content-Type':blob.type,'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(namaBerkasPendaftaran(calon.nomor,labelBerkasPendaftaran(b.jenis,syarat),ekstensiPendaftaran(b.nama_asli))),'Cache-Control':'private, no-store'}});
    }catch{return gagal(502)}
  }
  const pmb=await awal;
  if(pmb.error)return gagal(502);
  const pendaftaran=pmb.data.map(b=>{
      const label=labelBerkasPendaftaran(b.jenis,syarat);
      const ext=ekstensiPendaftaran(b.nama_asli);
      return {id:b.id,nama:namaBerkasPendaftaran(calon.nomor,label,ext),jenis:b.jenis,kategori:'pendaftaran',status:'terunggah',catatan:null,versi:1,label,grup:'Berkas pendaftaran',url:'/api/rpl/dokumen-kaprodi?pengajuan='+id+'&berkas='+b.id};
  });
  if(profil.peran!=='kaprodi')return NextResponse.json(pendaftaran,{headers:{'Cache-Control':'private, no-store'}});
  const [detail,aturan]=await Promise.all([s.db.rpc('rpl_detail_pengajuan',{p_pengajuan:id}),s.db.rpc('rpl_daftar_syarat_berkas')]);
  if(detail.error||!detail.data)return gagal(502);
  const nama=new Map<string,string>((aturan.data??[]).map((a:{kode:string;nama:string})=>[a.kode,a.nama]));
  const terbaru=new Map<string,Berkas>();
  for(const b of (detail.data.berkas??[]) as Berkas[]){
    const k=b.kategori+'/'+b.jenis;
    if((terbaru.get(k)?.versi??0)<b.versi)terbaru.set(k,b);
  }
  const dokumen=[
    ...Array.from(terbaru.values(),b=>({...b,label:nama.get(b.jenis)??b.jenis,grup:b.kategori==='susulan'?'Bukti sanggahan':'Berkas RPL',url:'/api/rpl/berkas?id='+b.id})),
    ...pendaftaran,
  ];
  if(aturan.error)return gagal(502);
  const a1=detail.data.kasusA1==='pindahan'?'a1_pindah':detail.data.kasusA1==='mengundurkan_diri'?'a1_pengunduran_diri':'a1_ijazah';
  const kosong=((aturan.data??[]) as {kode:string;nama:string;aktif:boolean}[]).filter(a=>a.aktif&&(a.kode===a1||/^a(?:[2-9]|1[0-6])$/.test(a.kode))&&!terbaru.has('awal/'+a.kode))
    .map(a=>({id:a.kode,jenis:a.kode,label:a.nama,grup:'Berkas RPL',kosong:true}));
  return NextResponse.json([...dokumen,...kosong],{headers:{'Cache-Control':'private, no-store'}});
}

