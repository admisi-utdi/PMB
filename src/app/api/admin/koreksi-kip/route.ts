import {kuotaUnggah} from '@/lib/server/request-security';
import {periksaBerkas} from '@/lib/server/validasi-berkas';
import {bacaJson} from '@/lib/server/request-security';
import {NextResponse} from 'next/server';
import {adminDb,session} from '@/lib/server/pmb-auth';

export const runtime='nodejs';
const bucket='berkas-pmb';
const maksimum=6*1024*1024;
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const jenisBerkas=/^[a-z][a-z0-9_]{1,49}$/;
const ekstensi:Record<string,string>={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'};
type Syarat={jenis:string;format_berkas:string[]};

function gagal(pesan:string,status=400){return NextResponse.json({pesan},{status})}
function isiCocok(awal:Buffer,mime:string){
 if(mime==='application/pdf')return awal.subarray(0,5).toString()==='%PDF-';
 if(mime==='image/jpeg')return awal[0]===255&&awal[1]===216&&awal[2]===255;
 return mime==='image/png'&&awal.equals(Buffer.from([137,80,78,71,13,10,26,10]));
}
function objek(data:unknown):data is Record<string,unknown>{return !!data&&typeof data==='object'&&!Array.isArray(data)}
function teks(data:unknown){return typeof data==='string'?data.trim():''}

export async function POST(request:Request){
 const s=await session(request);
 if(!s)return gagal('Silakan masuk kembali.',401);
 const {data:admin}=await s.db.rpc('admin_pmb');
 if(admin!==true)return gagal('Perubahan pembiayaan KIP hanya dapat dilakukan Admin.',403);
 const body:unknown=await bacaJson(request).catch(()=>null);
 if(!objek(body))return gagal('Permintaan koreksi tidak valid.');
 const tindakan=teks(body.tindakan),pendaftaranId=teks(body.pendaftaran_id),paketId=teks(body.paket_id);
 const seleksi=teks(body.dasar_seleksi);
 if(!uuid.test(pendaftaranId)||!uuid.test(paketId)||!seleksi||!['unggah','simpan'].includes(tindakan)){
  return gagal('Pilih pendaftaran, paket KIP tujuan, dan dasar seleksi.');
 }

 const {data:calon}=await s.db.from('pendaftaran').select('id,status,mundur_pada,paket_biaya_id,konfigurasi_id')
  .eq('id',pendaftaranId).maybeSingle();
 if(!calon||calon.paket_biaya_id||calon.mundur_pada||!['dikirim','diperiksa'].includes(calon.status)){
  return gagal('Pendaftaran ini belum dapat dipindahkan ke KIP.',409);
 }
 const {data:tagihan,error:galatTagihan}=await s.db.from('tagihan')
  .select('id,jenis,status,nomor_keuangan,dikirim_keuangan_pada').eq('pendaftaran_id',pendaftaranId);
 if(galatTagihan)return gagal('Tagihan pendaftaran belum dapat diperiksa.',502);
 const rekonsiliasi='Tagihan sudah diproses. Rekonsiliasi Keuangan diperlukan sebelum pindah ke KIP.';
 if(tagihan?.some(t=>t.jenis!=='pendaftaran'||t.status!=='belum_bayar'||t.nomor_keuangan||t.dikirim_keuangan_pada)){
  return gagal(rekonsiliasi,409);
 }
 if(tagihan?.length){
  const {data:riwayat,error}=await s.db.from('riwayat_verifikasi_pembayaran_pmb').select('id').in('tagihan_id',tagihan.map(t=>t.id)).limit(1);
  if(error)return gagal('Riwayat tagihan belum dapat diperiksa.',502);
  if(riwayat?.length)return gagal(rekonsiliasi,409);
 }
 const [paket,gelombang]=await Promise.all([
  s.db.from('paket_biaya_pmb').select('kode_prodi,gelombang_id')
   .eq('id',paketId).eq('konfigurasi_id',calon.konfigurasi_id).eq('aktif',true).eq('kelompok','kip')
   .eq('hasil','menunggu').eq('jalur','non_rpl').eq('kelas','reguler').eq('cara_kuliah','tatap_muka').maybeSingle(),
  s.db.rpc('gelombang_aktif_pmb',{p_konfigurasi:calon.konfigurasi_id}),
 ]);
 if(paket.error||gelombang.error||!paket.data||!gelombang.data||
  (paket.data.gelombang_id&&paket.data.gelombang_id!==gelombang.data)){
  return gagal('Paket KIP tujuan belum tersedia pada gelombang aktif.',409);
 }
 const [persyaratan,tarif]=await Promise.all([
  s.db.rpc('persyaratan_untuk_pilihan_klaim',{
   p_konfigurasi:calon.konfigurasi_id,p_prodi:paket.data.kode_prodi,p_paket:paketId,p_seleksi:seleksi,p_klaim_s2:null,
  }),
  s.db.from('pengaturan_prodi').select('seleksi').eq('konfigurasi_id',calon.konfigurasi_id)
   .eq('kode_prodi',paket.data.kode_prodi).maybeSingle(),
 ]);
 if(tarif.error||!tarif.data?.seleksi?.includes(seleksi))return gagal('Dasar seleksi tidak tersedia untuk prodi tujuan.',409);
 if(persyaratan.error)return gagal('Persyaratan KIP belum dapat dibaca.',502);
 const aturan=(persyaratan.data??[]) as Syarat[];
 const folder=s.user.id+'/koreksi-kip/'+pendaftaranId+'/';
 const layanan=adminDb();
 const penyimpanan=layanan.storage.from(bucket);
 if(tindakan==='unggah'){
  const jenis=teks(body.jenis),mime=teks(body.mime),ukuran=body.ukuran;
  if(!jenisBerkas.test(jenis)||!ekstensi[mime]||typeof ukuran!=='number'||!Number.isInteger(ukuran)||
   ukuran<1||ukuran>maksimum||!aturan.some(x=>x.jenis===jenis&&x.format_berkas.includes(mime))){
   return gagal('Format atau ukuran berkas tidak sesuai dengan syarat KIP.');
  }
  await kuotaUnggah(s.user.id,ukuran);
  const lokasi=folder+jenis+'/'+crypto.randomUUID()+'.'+ekstensi[mime];
  const {data,error}=await penyimpanan.createSignedUploadUrl(lokasi,{upsert:false});
  if(error||!data)return gagal('Izin unggah berkas KIP belum dapat dibuat.',502);
  return NextResponse.json({lokasi,token:data.token},{headers:{'Cache-Control':'no-store'}});
 }

 if(!objek(body.isian)||typeof body.alasan!=='string'||!Array.isArray(body.berkas)||body.berkas.length>20){
  return gagal('Data koreksi KIP belum lengkap.');
 }
 const lampiran:{jenis:string;lokasi:string;nama:string}[]=[];
 const jenisDipakai=new Set<string>();
 for(const berkas of body.berkas){
  if(!objek(berkas))return gagal('Daftar berkas KIP tidak valid.');
  const jenis=teks(berkas.jenis),lokasi=teks(berkas.lokasi),nama=teks(berkas.nama);
  const syarat=aturan.find(x=>x.jenis===jenis);
  const awalan=folder+jenis+'/';
  const namaLokasi=lokasi.slice(awalan.length);
  const [id,ext]=namaLokasi.split('.');
  if(!syarat||jenisDipakai.has(jenis)||!nama||nama.length>180||!lokasi.startsWith(awalan)||!uuid.test(id)||
   namaLokasi!==id+'.'+ext||!Object.values(ekstensi).includes(ext)){
   return gagal('Daftar berkas KIP tidak valid.');
  }
  const {data,error}=await penyimpanan.download(lokasi);
  if(error||!data)return gagal('Berkas belum selesai diunggah. Silakan coba lagi.',409);
  const mime=data.type.split(';',1)[0];
  if(!syarat.format_berkas.includes(mime)||ekstensi[mime]!==ext||data.size<1||data.size>maksimum||
   !isiCocok(Buffer.from(await data.slice(0,8).arrayBuffer()),mime)){
   return gagal('Isi atau format berkas tidak sesuai dengan syarat KIP.');
  }
  try{const clean=await periksaBerkas(new Uint8Array(await data.arrayBuffer()),mime);if(mime!=='application/pdf'){const {error}=await penyimpanan.update(lokasi,clean,{contentType:mime});if(error)return gagal('Dokumen belum dapat diproses.',502)}}catch{return gagal('Dokumen memuat format atau konten yang tidak diizinkan.')}
  lampiran.push({jenis,lokasi,nama});jenisDipakai.add(jenis);
 }
 const {error}=await layanan.rpc('koreksi_pembiayaan_kip_pmb',{
  p_admin:s.user.id,p_pendaftaran:pendaftaranId,p_paket:paketId,
  p_data:{...body.isian,dasar_seleksi:seleksi,berkas:lampiran},p_alasan:body.alasan.trim(),
 });
 if(error)return error.code==='P0001'?gagal(error.message,409):gagal('Koreksi pembiayaan KIP belum dapat disimpan.',502);
 return NextResponse.json({tersimpan:true},{headers:{'Cache-Control':'no-store'}});
}
