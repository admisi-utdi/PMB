import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
import {bacaEksporKip} from '../src/lib/server/ekspor-kip.ts';

const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const admin=id(1),pemilik=id(2),lain=id(3),versi=id(4),registrasi=id(5),group=id(6),draft=id(7);
const nik='0011223344556677',nomor='0123456789012345678',jenis='kip_pasca_ktp';
const csv=Buffer.from('Ekspor KIP\nNIK;No. Pendaftaran;NISN;Nama Siswa;Desil DTSEN\n'+nik+';'+nomor+';123456789;"Simulasi, Uji";Desil 3\n');
const baris=await bacaEksporKip(csv,'kip.csv');
assert.equal(baris[0].nomor_kip,nomor);
assert.equal(baris[0].nik,nik);
assert.equal(baris[0].baris,3);
const dotted=await bacaEksporKip(Buffer.from('NIK;No. Pendaftaran\n'+nik+';0123.456.78901.2345.678'),'ekspor.csv');
assert.equal(dotted[0].nomor_kip,nomor);
const dataKartu=await bacaEksporKip(Buffer.from('NIK;No. Pendaftaran;No. KIP;Desil DTSEN\n'+nik+';'+nomor+';00012AB;2'),'kip.csv');
assert.equal(dataKartu[0].kartu_kip,'00012AB');
assert.equal(dataKartu[0].desil,'2');
if(process.argv[2]){
 const contoh=await bacaEksporKip(readFileSync(process.argv[2]),'kip.xlsx');
 assert.equal(contoh.length,10);
 assert(contoh.every(item=>item.nik?.length===16&&item.nomor_kip?.length===19));
}
const db=new PGlite();
const q=(query,params=[])=>db.query(query,params);
async function masuk(user,role='authenticated'){
 await db.exec('reset role');
 await q("select set_config('test.uid',$1,false)",[user??'']);
 await db.exec('set role '+role);
}
try{
 await db.exec('create role anon;create role authenticated;create role service_role;create schema pmb_private;create schema storage;create schema auth;');
 await db.exec(readFileSync('scripts/fixtures/paket-matriks-schema.sql','utf8'));
 await db.exec('alter table public.pendaftaran add primary key(id); alter table public.konfigurasi_pmb add primary key(id); alter table public.program_studi add primary key(kode);');
 await db.exec("create function auth.uid() returns uuid language sql as 'select nullif(current_setting(''test.uid'',true),'''')::uuid';");
 await db.exec("create function public.admin_pmb() returns boolean language sql as 'select auth.uid()=''"+admin+"''::uuid';");
 await db.exec("create function public.calon_pmb_aktif() returns boolean language sql as 'select auth.uid() in (''"+pemilik+"''::uuid,''"+lain+"''::uuid)';");
 await db.exec('create table public.pengguna(id uuid primary key);create table public.data_kip_pendaftaran(pendaftaran_id uuid primary key,kode_prodi_2 text);');
 await db.exec('create table public.data_awal_pendaftaran(pendaftaran_id uuid primary key,jenis_identitas text,nomor_identitas text);');
 await db.exec('create table if not exists public.unggahan_drive_pmb(pengguna_id uuid,lokasi_berkas text,pendaftaran_id uuid,jenis text,mime text,nama_asli text,pengunggah_admin_id uuid);');
 await db.exec('create table if not exists public.berkas_pendaftaran(id uuid primary key default gen_random_uuid(),pendaftaran_id uuid,jenis text,nama_asli text,lokasi_berkas text,unique(pendaftaran_id,jenis)); create table storage.objects(bucket_id text,name text,metadata jsonb);');
 await db.exec('create table public.persyaratan_pmb(id uuid primary key default gen_random_uuid(),konfigurasi_id uuid,tahap integer not null default 2 check(tahap in (2,3)),jenis text,nama text,keterangan text default \'\',jenjang text,jalur text,kelompok text,dasar_seleksi text,kode_prodi text,paket_id uuid,klaim_s2 text,format_berkas text[] default array[\'application/pdf\'],wajib boolean default true,aktif boolean default true,urutan integer,kelas text);');
 await q('insert into pengguna values($1),($2),($3)',[admin,pemilik,lain]);
 await q("insert into konfigurasi_pmb(id,nama,status,tahun_akademik_mulai,kelompok_periode_id) values($1,'Periode Uji','terbit',2027,$2)",[versi,group]);
 await q("insert into program_studi(kode,nama,jenjang) values('IF','Informatika','S1'),('SI','Sistem Informasi','S1')");
 await q("insert into persyaratan_pmb(konfigurasi_id,tahap,jenis,nama) values($1,2,'rapor','Rapor'),($1,3,'pas_foto','Pas foto')",[versi]);
 await q("insert into pendaftaran(id,pengguna_id,konfigurasi_id,kode_prodi,nomor,nama,telepon,asal_sekolah,dasar_seleksi,cara_kuliah,status,rincian_biaya,kelompok_periode_id,hasil_pembiayaan) values($1,$2,$3,'IF','UJI1','Calon Uji','+628123456789','Sekolah','rapor','tatap_muka','dikirim','{}',$4,'menunggu')",[registrasi,pemilik,versi,group]);
 await q("insert into public.data_awal_pendaftaran(pendaftaran_id,jenis_identitas,nomor_identitas) values($1,'nik',$2)",[registrasi,nik]);
 await q("insert into data_kip_pendaftaran values($1,'SI')",[registrasi]);
 await db.exec(readFileSync('supabase/migrations/20261229210000_seleksi_dan_berkas_kip.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20261229212000_detail_dan_biaya_daftar_kip.sql','utf8'));
 await db.exec("create table public.penerbitan_nim_pmb(pendaftaran_id uuid primary key,nim text,status_nim text)");
 await db.exec(readFileSync('supabase/migrations/20261229213000_antrean_terpadu_kip.sql','utf8'));
 await db.exec('create trigger salin_persyaratan_pmb after insert on public.konfigurasi_pmb for each row execute function public.salin_persyaratan_pmb()');
 await q("insert into konfigurasi_pmb(id,nama,status,tahun_akademik_mulai,kelompok_periode_id) values($1,'Draft Uji','rancangan',2027,$2)",[draft,group]);
 assert.deepEqual((await q('select tahap,count(*)::int n from persyaratan_pmb where konfigurasi_id=$1 group by tahap order by tahap',[draft])).rows,
  [{tahap:2,n:1},{tahap:3,n:1},{tahap:4,n:11}]);
 assert.equal((await q("select prioritas_kip from persyaratan_pmb where konfigurasi_id=$1 and jenis='kip_pasca_desil'",[draft])).rows[0].prioritas_kip,1);
 const impor=async(records,simpan=false,tahun=2027)=>(await q('select impor_portal_kip_pmb($1,$2,$3) h',[tahun,JSON.stringify(records),simpan])).rows[0].h;
 const daftar=async()=>(await q("select antrean_kip_pmb(2027) h")).rows[0].h;
 const status=async()=>(await q('select status_seleksi_kip_calon_pmb() h')).rows[0].h;
 const cekBerkas=async()=>(await q('select * from berkas_pencalonan_kip_pmb($1)',[registrasi])).rows;
 const seleksi=async(prodi=null,revisi=null,mundur=false)=>(await q("select simpan_penilaian_kip_pmb($1,$2,79.25,'2027-01-02T09:00:00+07:00','lulus','Catatan uji','aspirasi',$3,$4) h",[registrasi,revisi,prodi,mundur])).rows[0].h;
 const lokasi=pemilik+'/drive/simulasi';
 const kirim=()=>q('select kirim_berkas_pencalonan_kip_pmb($1,$2)',[registrasi,JSON.stringify([{jenis,lokasi,nama:'KTP.pdf'}])]);

 await masuk(admin);
 assert.equal((await daftar())[0].status_portal,'belum');
 await assert.rejects(seleksi('SI'),/Cocokkan/);
 assert.equal((await impor(baris)).cocok,1);
 assert.equal((await daftar())[0].status_portal,'belum');
 assert.equal((await impor(baris,true)).tersimpan,1);
 assert.equal((await impor(baris,true)).tersimpan,0);
 const kartu='0012-AB';
 const extras=[1,2,3].map(i=>({...baris[0],nik:'111111111111100'+i,nomor_kip:'111111111111111110'+i,nama:'Calon impor '+i}));
 const empat=[{...baris[0],kartu_kip:kartu},...extras];
 assert.equal((await impor(empat,true)).tersimpan,4);
 assert.equal((await impor(empat,true)).tersimpan,0);
 let semua=await daftar();
 assert.equal(semua.length,4);
 assert.equal(semua[0].kartu_kip,kartu);
 assert.equal(semua.filter(u=>u.status_portal==='belum_pmb'&&u.nomor===null&&u.nim===null).length,3);
 const simpanPortal=rev=>q("select simpan_penilaian_portal_kip(2027,$1,$2,'reguler',80,null,'lulus','Sudah wawancara')",[extras[0].nik,rev]);
 await simpanPortal(null);
 await assert.rejects(simpanPortal(null),/berubah/);
 await impor(empat,true);
 assert.equal((await daftar()).find(c=>c.nik===extras[0].nik).nilai_tpa,80);
 await masuk(pemilik);
 await assert.rejects(simpanPortal(null),/Admin/);
 await db.exec('reset role');
 const baru=id(78);
 await q("insert into pendaftaran(id,pengguna_id,konfigurasi_id,kode_prodi,nomor,nama,telepon,asal_sekolah,dasar_seleksi,cara_kuliah,status,rincian_biaya,kelompok_periode_id,hasil_pembiayaan) values($1,$2,$3,'IF','AWAL','Simulasi','08123456789','SMA','rapor','tatap_muka','dikirim','{}',$4,'menunggu')",[baru,lain,versi,group]);
 await q("insert into data_kip_pendaftaran values($1,'SI')",[baru]);
 await q("insert into data_awal_pendaftaran values($1,'nik',$2)",[baru,extras[0].nik]);
 await masuk(admin);
 semua=await daftar();
 assert.equal(semua.length,4);
 assert.equal(semua.find(r=>r.id===baru).hasil_wawancara,'lulus');
 await assert.rejects(simpanPortal(null),/pencocokan berubah/);
 await db.exec('reset role');
 await q('delete from data_kip_pendaftaran where pendaftaran_id=$1',[baru]);
 await masuk(admin);
 const duplikat=[baris[0],{...baris[0],baris:6}];
 assert.equal((await impor(duplikat,true)).perlu_periksa,2);
 assert.equal((await impor([{...baris[0],nik:'0000000000000000'}])).perlu_periksa,1);
 assert.equal((await impor([{...baris[0],nomor_kip:'1.23e+19'}])).perlu_periksa,1);
 assert.equal((await daftar())[0].status_portal,'cocok');
 await assert.rejects(seleksi('MTI'),/prodi pilihan/);
 for(const [nilai,hasil] of [[null,'lulus'],[80,'belum'],[80,'pending'],[80,'tidak_lulus']]){
  await assert.rejects(q("select simpan_penilaian_kip_pmb($1,null,$2,null,$3,'','reguler','SI')",[registrasi,nilai,hasil]),/nilai TPA, wawancara lulus/);
 }
 const tpa=await seleksi();
 assert.equal((await daftar())[0].jenis_kip,'aspirasi');
 assert.equal((await daftar())[0].nik,nik);
 await assert.rejects(seleksi('SI'),/berubah/);
 await masuk(pemilik);
 assert.equal((await status()).nilai_tpa,79.25);
 assert.equal((await status()).bisa_unggah,false);
 assert.equal((await cekBerkas()).length,0);
 await assert.rejects(kirim(),/belum dapat diunggah/);
 await assert.rejects(impor(baris,true),/Admin/);
 await masuk(admin);
 const calonkan=await seleksi('SI',tpa);

 await masuk(null,'service_role');
 assert.equal((await q('select * from aturan_unggah_kip_pmb($1,$2,$3)',[registrasi,pemilik,jenis])).rows.length,1);
 assert.equal((await q('select * from aturan_unggah_kip_pmb($1,$2,$3)',[registrasi,lain,jenis])).rows.length,0);
 await db.exec('reset role');
 await q("insert into unggahan_drive_pmb(pengguna_id,lokasi_berkas,jenis,mime,nama_asli) values($1,$2,$3,'application/pdf','KTP.pdf')",[pemilik,lokasi,jenis]);
 await masuk(lain);
 await assert.rejects(cekBerkas(),/tidak tersedia/);
 assert.equal(await status(),null);
 await masuk(pemilik);
 assert.equal((await status()).bisa_unggah,true);
 assert.equal((await cekBerkas()).length,11);
 await kirim();
 await kirim();
 let berkas=(await cekBerkas()).find(r=>r.jenis===jenis);
 assert.equal(berkas.status,'menunggu');

 await masuk(admin);
 await q("select periksa_berkas_pencalonan_kip_pmb($1,$2,$3,'perbaiki','Lebih jelas')",[registrasi,berkas.berkas_id,berkas.revisi]);
 await assert.rejects(q("select periksa_berkas_pencalonan_kip_pmb($1,$2,$3,'sesuai','')",[registrasi,berkas.berkas_id,berkas.revisi]),/sudah berubah/);
 const tetapkan=()=>q("select tetapkan_seleksi_kip($1,$2,'aspirasi',79.25,null,'lulus','Uji')",[registrasi,calonkan]);
 await assert.rejects(tetapkan(),/Periksa berkas/);
 await db.exec('begin;reset role');
 await q("update persyaratan_pmb set aktif=false where tahap=4 and jenis<>$1",[jenis]);
 await q("update pmb_private.kip_periksa_berkas_pmb set status='sesuai' where berkas_id=$1",[berkas.berkas_id]);
 await masuk(admin);
 await tetapkan();
 assert((await daftar())[0].ditetapkan_pada);
 await masuk(pemilik);
 assert.equal((await status()).bisa_unggah,false);
 assert.equal((await status()).ditetapkan,true);
 await db.exec('rollback');
 await masuk(admin);
 await seleksi(null,calonkan,true);
 await masuk(pemilik);
 assert.equal((await status()).bisa_unggah,false);
 assert.equal((await status()).mundur,true);
 assert.equal((await cekBerkas()).find(r=>r.jenis===jenis).status,'perbaiki');
 await assert.rejects(kirim(),/belum dapat diunggah/);
 await db.exec('reset role');
 assert.equal((await q('select count(*)::int n from tagihan')).rows[0].n,0);
 // Pengajuan dengan biaya nol atau berbayar mengikuti nominal paket saat formulir dikirim.
 await db.exec(`create function pmb_private.calon_aktif(uuid) returns boolean language sql as $$select true$$;
 create function public.petugas_pmb() returns boolean language sql as $$select true$$;
 create table public.riwayat_pendaftaran(pendaftaran_id uuid,status text,petugas_id uuid,catatan text);
 create view public.tagihan_aktif_pmb as select * from public.tagihan;
 create function public.hitung_paket_biaya_pmb(p uuid,sks integer) returns jsonb language sql as $$
 select jsonb_build_object('biaya_daftar',biaya_daftar,'gelombang_id',gelombang_id) from public.paket_biaya_pmb where id=p$$;
 alter table public.pendaftaran alter column kelompok_periode_id set default gen_random_uuid();`);
 await q("update konfigurasi_pmb set mulai=current_date-1,selesai=current_date+1 where id=$1",[versi]);
 const buatPaket=async(hasil,biaya)=>(await q("insert into paket_biaya_pmb(konfigurasi_id,kode_prodi,nama,kelompok,program,hasil,jalur,biaya_daftar,tunggu_hasil) values($1,'IF','Uji','kip','KIP',$2,'non_rpl',$3,$2='menunggu') returning id",[versi,hasil,biaya])).rows[0].id;
 const lolos=await buatPaket('lolos',0);
 for(const biaya of [0,75000]){
  const paket=await buatPaket('menunggu',biaya);
  const p=(await q("select pmb_private.kirim_pendaftaran_paket($1,null,$2,'Uji KIP','08123456789','SMA Uji',public.hitung_paket_biaya_pmb($2,null)) as id",[pemilik,paket])).rows[0].id;
  await q("select public.tetapkan_hasil_paket($1,'lolos',$2,'Sudah diperiksa')",[p,lolos]);
  const tagihan=(await q("select nominal::int as nominal from tagihan where pendaftaran_id=$1 and jenis='pendaftaran'",[p])).rows;
  assert.deepEqual(tagihan,biaya?[{nominal:biaya}]:[]);
  assert.equal((await q('select rincian_biaya from pendaftaran where id=$1',[p])).rows[0].rincian_biaya.biaya_daftar,biaya);
 }
 console.log('PASS impor CSV/XLSX, identitas teks, idempoten, TA, TPA, wawancara, pencalonan, akses, unggahan, review, mundur.');
}catch(error){
 console.error(error.message,error.detail??'',error.where??'');
 process.exitCode=1;
}finally{await db.close()}
