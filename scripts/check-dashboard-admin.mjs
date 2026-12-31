import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const one=(sql,params=[])=>db.query(sql,params).then(({rows})=>rows[0]);
const baca=year=>one('select public.dashboard_admin_pmb($1) as d',[year??null]).then(r=>r.d);
const filter=(tahun=null,gelombang=null,prodi=null)=>one(
 'select public.dashboard_admin_sekolah(p_tahun => $1,p_gelombang => $2,p_prodi => $3) as d',
 [tahun,gelombang,prodi]
).then(r=>r.d);
const save=(year,rows)=>one('select public.simpan_target_pmb($1,$2)',[year,JSON.stringify(rows)]);
const row=(kode_prodi,target,revisi=null)=>({kode_prodi,target,revisi});
const migration=readdirSync('supabase/migrations').find(f=>f.endsWith('_dashboard_target_pmb.sql'));
const filterMigration=readdirSync('supabase/migrations').find(f=>f.endsWith('_dashboard_filter_asal_sekolah.sql'));
function cekJumlah(d){
 const total=rows=>rows.reduce((n,v)=>n+v,0);
 const r=d.rekap;
 assert.equal(total(Object.values(d.tahap)),d.jumlah);
 assert.equal(r.rpl+r.non_rpl,d.jumlah);
 assert.equal(r.pagi+r.karyawan+r.tanpa_kelas,d.jumlah);
 assert.equal(r.kip+r.non_kip,d.jumlah);
 assert.equal(total(d.sebaran.map(v=>v.jumlah)),d.jumlah);
 assert.equal(total(d.sebaran.map(v=>v.aktif)),d.tahap.selesai);
}
try {
 await db.exec(`
  create role anon;
  create role authenticated;
  create schema pmb_private;
  create schema auth;
  create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
  create function public.admin_pmb() returns boolean language sql as $$select current_setting('test.role',true)='admin'$$;
  create table program_studi(kode text primary key,jenjang text,nama text);
  create table konfigurasi_pmb(id integer primary key,tahun_akademik_mulai integer,status text);
  create table paket_biaya_pmb(id integer primary key,kelas text,jalur text,kelompok text);
  create table pendaftaran(id integer primary key,kode_prodi text,status text,mundur_pada timestamptz,hasil_pembiayaan text,
    rincian_biaya jsonb,konfigurasi_id integer,paket_biaya_id integer);
  create table data_awal_pendaftaran(pendaftaran_id integer primary key,jalur_masuk text,provinsi_tinggal text);
  create table penerbitan_nim_pmb(pendaftaran_id integer primary key,status_nim text,diaktivasi_pada timestamptz);
  create table tagihan(pendaftaran_id integer,jenis text,nominal bigint,pembayar text,status text,aktif boolean default true,urutan integer default 1);
  insert into program_studi values ('IF','S1','Informatika'),('SI','S1','Sistem Informasi'),('TI','S2','Teknologi Informasi');
  insert into konfigurasi_pmb values (1,2027,'terbit'),(2,2027,'arsip'),(3,2028,'rancangan'),(4,2026,'arsip');
  insert into paket_biaya_pmb values (1,'reguler','non_rpl','reguler'),(2,'karyawan','rpl','reguler'),(3,'reguler','non_rpl','kip');
  insert into pendaftaran values
   (1,'IF','dikirim',null,'langsung','{"biaya_daftar":100}',1,1),
   (2,'IF','diperiksa',null,'menunggu','{"biaya_daftar":0,"kelompok":"kip"}',1,3),
   (3,'SI','diterima',null,'lolos','{"biaya_daftar":0,"kelompok":"kip"}',1,3),
   (4,'IF','diterima',null,'langsung','{"biaya_daftar":0}',1,2),
   (5,'SI','ditolak',null,'langsung','{"biaya_daftar":100}',2,1),
   (6,'IF','diterima',now(),'langsung','{"biaya_daftar":0}',2,2),
   (7,'TI','diterima',null,'langsung','{"biaya_daftar":0,"tagihan_pertama":200}',2,1),
   (8,'SI','diterima',null,'langsung','{"biaya_daftar":0}',1,1),
   (9,'IF','diterima',null,'langsung','{"biaya_daftar":100}',1,1),
   (10,'IF','dikirim',null,'langsung','{"biaya_daftar":0}',4,1),
   (11,'SI','diterima',null,'langsung','{"biaya_daftar":100,"individual":{}}',1,1);
  insert into data_awal_pendaftaran values(3,'non_rpl','Bali'),(4,'rpl','Bali '),(7,'non_rpl','Jawa Tengah');
  insert into penerbitan_nim_pmb values (4,'berlaku',now()),(6,'dilepas',now()),(8,'berlaku',null);
  insert into tagihan values
   (1,'pendaftaran',100,'calon','belum_bayar'),(3,'kuliah_pertama',0,'program','lunas'),
   (7,'ipi',200,'calon','lunas'),
   (9,'pendaftaran',100,'calon','lunas'),(9,'kuliah_pertama',200,'calon','belum_bayar'),
   (11,'pendaftaran',100,'calon','lunas'),(11,'kuliah_pertama',0,'calon','lunas');
  insert into tagihan values (7,'ipi',200,'calon','belum_bayar',true,2),(11,'kuliah_pertama',400,'calon','belum_bayar',false,1);
  create table gelombang_pmb(id integer primary key,konfigurasi_id integer,nama text);
  insert into gelombang_pmb values (11,1,'Gelombang I'),(12,1,'Gelombang II'),
   (21,2,'Gelombang I'),(22,2,'Gelombang III'),(31,3,'Gelombang Rancangan'),
   (41,4,'Gelombang I'),(42,4,'Gelombang Khusus');
  alter table pendaftaran add column gelombang_id integer,add column asal_sekolah text;
  update pendaftaran set gelombang_id=case
   when id in (1,3,4) then 11 when id in (2,8,9) then 12
   when id in (5,6) then 21 when id=7 then 22 when id=10 then 41 end;
  update pendaftaran set asal_sekolah='SMA Contoh' where id in (2,3,4);
  update pendaftaran set asal_sekolah='Kampus Contoh' where id=7;
  alter table data_awal_pendaftaran add column provinsi_asal text,add column kota_kabupaten_asal text;
  insert into data_awal_pendaftaran values (2,'non_rpl',null,'DI Yogyakarta','Kabupaten Bantul');
  update data_awal_pendaftaran set provinsi_asal='DI Yogyakarta',kota_kabupaten_asal='Kabupaten Sleman'
    where pendaftaran_id in (3,4);
  update data_awal_pendaftaran set provinsi_asal='  ' where pendaftaran_id=7;
 `);
 await db.exec(readFileSync('supabase/migrations/'+migration,'utf8'));
 await db.exec(readFileSync('supabase/migrations/'+filterMigration,'utf8'));
 await db.exec("set role anon");
 await assert.rejects(baca(),/permission denied/);
 await assert.rejects(filter(),/permission denied/);
 await assert.rejects(save(2027,[row('SI',1)]),/permission denied/);
 await db.exec("reset role; set role authenticated; set test.role='admin'");
 await assert.rejects(baca(),/Admin aktif/);
 await assert.rejects(filter(),/Admin aktif/);
 await assert.rejects(save(2027,[row('SI',1)]),/Admin aktif/);
 await db.exec("set test.uid='11111111-1111-4111-8111-111111111111'");
 for(const role of ['operator','calon']){
  await db.exec("set test.role='"+role+"'");
  await assert.rejects(baca(),/Admin aktif/);
  await assert.rejects(filter(2027,'Gelombang I','IF'),/Admin aktif/);
  await assert.rejects(save(2027,[row('SI',1)]),/Admin aktif/);
 }
 await db.exec("set test.role='admin'");
 await assert.rejects(one("select * from pmb_private.target_pmb"),/permission denied/);
 const a=await baca();
 assert.equal(a.tahun,2027);
 assert.deepEqual(a.daftar_tahun,[2028,2027,2026]);
 assert.equal(a.jumlah,10);
 assert.deepEqual(a.tahap,{pemeriksaan:1,pembayaran:2,nim:4,selesai:1,ditolak:2});
 assert.deepEqual(a.rekap,{non_rpl:8,rpl:2,pagi:7,karyawan:2,tanpa_kelas:1,kip:2,non_kip:8});
 assert.deepEqual(a.sebaran,[{provinsi:'',jumlah:7},{provinsi:'Bali',jumlah:2},{provinsi:'Jawa Tengah',jumlah:1}]);
 assert.equal(a.prodi.length,3);
 const prodi=(d,k)=>d.prodi.find(b=>b.kode_prodi===k);
 assert.equal(prodi(a,'IF').aktif,1);
 assert.equal(prodi(a,'IF').pendaftar,5);
 assert(a.prodi.every(b=>b.target===null));
 assert.equal((await baca(2028)).jumlah,0);
 assert.equal((await baca(2026)).jumlah,1);
 await save(2027,[row('IF',35),row('SI',0)]);
 const b=await baca();
 assert.equal(prodi(b,'IF').target,35);
 assert.equal(prodi(b,'SI').target,0);
 // Lintas konfigurasi, termasuk pendaftar tanpa gelombang dan tanpa data wilayah.
 const semua=await filter();
 assert.equal(semua.tahun,2027);
 assert.deepEqual(semua.daftar_tahun,b.daftar_tahun);
 assert.deepEqual([...semua.daftar_gelombang].sort(),['Gelombang I','Gelombang II','Gelombang III']);
 assert.equal(semua.jumlah,10);
 assert.deepEqual(semua.tahap,b.tahap);
 assert.deepEqual(semua.rekap,b.rekap);
 assert.deepEqual(semua.prodi,b.prodi);
 // Nama yang sama di dua kabupaten harus terpisah. Alamat tinggal tidak boleh dipakai.
 assert.deepEqual([...semua.sebaran].sort((a,b)=>a.kabupaten.localeCompare(b.kabupaten)||a.sekolah.localeCompare(b.sekolah)),[
  {provinsi:'',kabupaten:'',sekolah:'',jumlah:6,aktif:0},
  {provinsi:'',kabupaten:'',sekolah:'Kampus Contoh',jumlah:1,aktif:0},
  {provinsi:'DI Yogyakarta',kabupaten:'Kabupaten Bantul',sekolah:'SMA Contoh',jumlah:1,aktif:0},
  {provinsi:'DI Yogyakarta',kabupaten:'Kabupaten Sleman',sekolah:'SMA Contoh',jumlah:2,aktif:1},
 ]);
 const satu=await filter(2027,'Gelombang I');
 assert.equal(satu.jumlah,5);
 assert.deepEqual(satu.tahap,{pemeriksaan:0,pembayaran:1,nim:1,selesai:1,ditolak:2});
 assert.deepEqual(satu.rekap,{non_rpl:3,rpl:2,pagi:3,karyawan:2,tanpa_kelas:0,kip:1,non_kip:4});
 const informatika=await filter(2027,null,'IF');
 assert.equal(informatika.jumlah,5);
 assert.equal(informatika.rekap.kip,1);
 const gabung=await filter(2027,'Gelombang I','IF');
 assert.equal(gabung.jumlah,3);
 assert.deepEqual(gabung.tahap,{pemeriksaan:0,pembayaran:1,nim:0,selesai:1,ditolak:1});
 assert.deepEqual(gabung.rekap,{non_rpl:1,rpl:2,pagi:1,karyawan:2,tanpa_kelas:0,kip:0,non_kip:3});
 assert.deepEqual(gabung.sebaran.find(w=>w.kabupaten==='Kabupaten Sleman'),
  {provinsi:'DI Yogyakarta',kabupaten:'Kabupaten Sleman',sekolah:'SMA Contoh',jumlah:1,aktif:1});
 const kosong=await filter(2027,'Gelombang III','SI');
 assert.equal(kosong.jumlah,0);
 assert.deepEqual(kosong.sebaran,[]);
 for(const d of [semua,satu,informatika,gabung,kosong]){
  assert.deepEqual(d.daftar_gelombang,semua.daftar_gelombang);
  assert.deepEqual(d.prodi,b.prodi,'Target dan capaian prodi tetap tahunan');
  cekJumlah(d);
 }
 const lalu=await filter(2026,'Gelombang I','IF');
 assert.equal(lalu.jumlah,1);
 assert.deepEqual([...lalu.daftar_gelombang].sort(),['Gelombang I','Gelombang Khusus']);
 assert.equal(lalu.tahap.pemeriksaan,1);
 assert.deepEqual(lalu.sebaran,[{provinsi:'',kabupaten:'',sekolah:'',jumlah:1,aktif:0}]);
 cekJumlah(lalu);
 const baru=await filter(2028);
 assert.equal(baru.jumlah,0);
 assert.deepEqual(baru.daftar_gelombang,[]);
 cekJumlah(baru);
 assert.equal(prodi(await baca(2026),'IF').target,null);
 await assert.rejects(save(2027,[row('IF',42)]),/berubah/);
 await assert.rejects(save(2027,[row('TI',5),row('ZZ',19)]),/tidak ditemukan/);
 assert.equal(prodi(await baca(),'TI').target,null);
 await assert.rejects(save(1990,[row('SI',2)]),/tidak ditemukan/);
 await assert.rejects(baca(1990),/tidak ditemukan/);
 for(const value of [-1,1.5,'5'])await assert.rejects(save(2027,[row('TI',value)]),/bilangan bulat/);
 await save(2027,[row('IF',25,prodi(b,'IF').revisi)]);
 assert.equal(prodi(await baca(),'IF').target,25);
 await assert.rejects(save(2027,[row('IF',40,prodi(b,'IF').revisi)]),/berubah/);
 await save(2027,[row('IF',null,prodi(await baca(),'IF').revisi)]);
 assert.equal(prodi(await baca(),'IF').target,null);
 await db.exec("reset role");
 assert.equal((await one('select count(*) n from pmb_private.riwayat_target_pmb')).n,4);
 await db.exec("insert into pendaftaran select n,'IF','dikirim',null,'langsung','{\"biaya_daftar\":0}',4,1 from generate_series(100,1150) n");
 assert.equal((await baca(2026)).tahap.pemeriksaan,1052);
 const besar=await filter(2026,null,'IF');
 assert.equal(besar.jumlah,1052);
 assert.equal(besar.tahap.pemeriksaan,1052);
 assert.equal(besar.sebaran.length,1);
 cekJumlah(besar);
 await db.exec('delete from konfigurasi_pmb');
 assert.equal((await baca()).tahun,null);
 assert.equal((await filter()).tahun,null);
 console.log('PASS Dashboard Admin, akses, tahapan, jalur/kelas/KIP, filter TA/gelombang/prodi, sebaran sekolah, target tahunan, konflik, riwayat dan >1.000 pendaftar.');
}finally{await db.close()}
