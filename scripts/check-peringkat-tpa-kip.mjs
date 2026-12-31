import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema pmb_private;
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
  create function public.admin_pmb() returns boolean language sql stable as $$ select current_setting('test.admin',true)='on' $$;
  create table public.konfigurasi_pmb(id uuid primary key,tahun_akademik_mulai integer);
  create table public.program_studi(kode text primary key,nama text);
  create table public.akreditasi_prodi_kip_pmb(tahun integer,kode_prodi text,usulan_ukt_spp bigint);
  create function pmb_private.kode_web_kip(p text) returns text language sql stable as $$ select case when p='Informatika' then 'IF' end $$;
  create table public.pendaftaran(id uuid primary key,nomor text,nama text,konfigurasi_id uuid,kode_prodi text,mundur_pada timestamptz,hasil_pembiayaan text);
  create table public.data_kip_pendaftaran(pendaftaran_id uuid primary key);
  create table public.data_awal_pendaftaran(pendaftaran_id uuid primary key,nomor_identitas text,jenis_identitas text);
  create table pmb_private.kip_seleksi_pmb(pendaftaran_id uuid primary key,jenis_kip text,nilai_tpa numeric,
   hasil_wawancara text,prodi_dicalonkan text,dicalonkan_pada timestamptz,ditetapkan_pada timestamptz,mundur_pada timestamptz);
  create table pmb_private.kip_portal_pmb(tahun integer,nik text,nama text,prodi_1 text,nomor_kip text,email_kip text,tanggal_daftar date);
  create table pmb_private.kip_penilaian_portal(tahun integer,nik text,jenis_kip text,nilai_tpa numeric,hasil_wawancara text);
  create table public.penerbitan_nim_pmb(pendaftaran_id uuid,nim text,status_nim text);
  create view pmb_private.kip_calon_terdaftar as select p.*,k.tahun_akademik_mulai tahun,a.nomor_identitas nik
   from public.pendaftaran p join public.konfigurasi_pmb k on k.id=p.konfigurasi_id
   join public.data_kip_pendaftaran d on d.pendaftaran_id=p.id
   left join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id;
  insert into public.konfigurasi_pmb values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',2027);
  insert into public.program_studi values('IF','Informatika');
  insert into public.pendaftaran values
   ('11111111-1111-4111-8111-111111111111','2700001','Ani','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','IF',null,null),
   ('22222222-2222-4222-8222-222222222222','2700002','Budi','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','IF',null,null),
   ('33333333-3333-4333-8333-333333333333','2700003','Citra','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','IF',null,null),
   ('44444444-4444-4444-8444-444444444444','2700004','Dewi','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','IF',null,null),
   ('55555555-5555-4555-8555-555555555555','2700005','Eko','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','IF',now(),null);
  insert into public.data_kip_pendaftaran select id from public.pendaftaran;
  insert into public.data_awal_pendaftaran values
   ('11111111-1111-4111-8111-111111111111','1000000000000001','nik'),
   ('22222222-2222-4222-8222-222222222222','1000000000000002','nik'),
   ('33333333-3333-4333-8333-333333333333','1000000000000003','nik'),
   ('44444444-4444-4444-8444-444444444444','1000000000000004','nik'),
   ('55555555-5555-4555-8555-555555555555','1000000000000005','nik');
  insert into pmb_private.kip_seleksi_pmb values
   ('11111111-1111-4111-8111-111111111111','reguler',90,'lulus','IF',null,null,null),
   ('22222222-2222-4222-8222-222222222222','reguler',90,'lulus','IF',null,null,null),
   ('33333333-3333-4333-8333-333333333333','reguler',null,'belum','IF',null,null,null),
   ('44444444-4444-4444-8444-444444444444','aspirasi',80,'lulus','IF',null,null,null),
   ('55555555-5555-4555-8555-555555555555','reguler',100,'lulus','IF',null,null,null);
  insert into pmb_private.kip_portal_pmb(tahun,nik,nama,prodi_1,nomor_kip,email_kip,tanggal_daftar) values
   (2027,'1000000000000001','Ani','Informatika','1234567890123456789','ani@kip.invalid','2026-06-15'),
   (2027,'1000000000000002','Budi','Informatika',null,null,null),
   (2027,'1000000000000003','Citra','Informatika',null,null,null),
   (2027,'1000000000000004','Dewi','Informatika',null,null,null),
   (2027,'1000000000000005','Eko','Informatika',null,null,null),
   (2027,'1000000000000006','Fajar','Informatika',null,null,null);
  insert into public.akreditasi_prodi_kip_pmb values(2027,'IF',500000);
  insert into pmb_private.kip_penilaian_portal values(2027,'1000000000000006','reguler',85,'lulus');
  set test.uid='99999999-9999-4999-8999-999999999999';set test.admin='on';`);
 const migrasi=readFileSync('supabase/migrations/20261231120000_kip_peringkat_dan_tabel.sql','utf8');
 await db.exec(migrasi.match(/create or replace function public\.peringkat_tpa_kip_pmb[\s\S]*?end \$\$;/)[0]);
 await db.exec('set role authenticated;');
 const reg=(await db.query("select public.peringkat_tpa_kip_pmb(2027,'reguler') as data")).rows[0].data;
 assert.deepEqual(reg.map(x=>[x.nama,x.peringkat_jenis]),[['Ani',1],['Budi',1],['Fajar',3],['Citra',null]]);
 assert.equal(reg[0].email_kip,'ani@kip.invalid');
 assert.equal(reg[0].tanggal_daftar,'2026-06-15');
 assert.equal(reg[0].usulan_ukt_spp,500000);
 assert.equal(reg[2].nomor,null);
 assert.equal(reg[3].nilai_tpa,null);
 const asp=(await db.query("select public.peringkat_tpa_kip_pmb(2027,'aspirasi') as data")).rows[0].data;
 assert.equal(asp.length,1);assert.equal(asp[0].nama,'Dewi');assert.equal(asp[0].peringkat_jenis,1);
 await db.exec("reset role;set test.admin='off';set role authenticated;");
 await assert.rejects(db.query("select public.peringkat_tpa_kip_pmb(2027,'reguler')"),/hanya untuk Admin/);
 console.log('Peringkat TPA: nilai sama, peserta belum PMB, belum dinilai, mundur, jenis KIP, dan akses lulus.');
}catch(e){console.error(e);process.exitCode=1}finally{await db.close()}
