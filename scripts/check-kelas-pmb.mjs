import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const config='11111111-1111-4111-8111-111111111111';
const regular='22222222-2222-4222-8222-222222222222';
const evening='33333333-3333-4333-8333-333333333333';
const nonRplEvening='44444444-4444-4444-8444-444444444444';
const migration=readFileSync('supabase/migrations/20261227150000_kelas_pagi_malam_dan_syarat_kerja.sql','utf8');

try{
 await db.exec(`
  create table public.konfigurasi_pmb(id uuid primary key,status text,terbit_pada timestamptz);
  create table public.program_studi(kode text primary key,jenjang text);
  create table public.gelombang_pmb(id uuid primary key,nama text);
  create table public.paket_biaya_pmb(id uuid primary key,konfigurasi_id uuid,kode_prodi text,
   aktif boolean,kelas text,jalur text,kelompok text,nama text,program text,hasil text,gelombang_id uuid);
  create table public.persyaratan_pmb(id uuid default gen_random_uuid(),konfigurasi_id uuid,jenis text,
   nama text,keterangan text,jenjang text,jalur text,kelompok text,dasar_seleksi text,kode_prodi text,
   paket_id uuid,klaim_s2 text,format_berkas text[],wajib boolean,aktif boolean,urutan int);
  insert into public.konfigurasi_pmb values ('${config}','terbit',now());
  insert into public.program_studi values ('IF','S1'),('MTI','S2');
  insert into public.paket_biaya_pmb values
   ('${regular}','${config}','IF',true,'reguler','rpl','rpl','RPL pagi','RPL','langsung',null),
   ('${evening}','${config}','IF',true,'karyawan','rpl','rpl','RPL malam','RPL','langsung',null),
   ('${nonRplEvening}','${config}','IF',true,'karyawan','non_rpl','karyawan','Non-RPL malam','Karyawan','langsung',null);
  insert into public.persyaratan_pmb
   (konfigurasi_id,jenis,nama,keterangan,jenjang,jalur,kelompok,format_berkas,wajib,aktif,urutan)
   values ('${config}','surat_kerja','Surat keterangan kerja','Khusus kelas Karyawan.',
   'S1','non_rpl','karyawan',array['application/pdf'],true,true,30);
 `);
 await db.exec(migration);
 await db.exec(migration);
 const count=async(id,selection)=>Number((await db.query(
  'select count(*)::int n from public.persyaratan_untuk_pilihan_klaim($1,$2,$3,$4,$5) where jenis=$6 and wajib',
  [config,'IF',id,selection,null,'surat_kerja'])).rows[0].n);
 assert.equal(await count(regular,null),0,'RPL kelas pagi tidak meminta surat kerja');
 assert.equal(await count(evening,null),1,'RPL kelas malam mewajibkan surat kerja');
 assert.equal(await count(nonRplEvening,'rapor'),1,'Non-RPL kelas malam mewajibkan surat kerja');
 assert.equal(await count(null,'rapor'),0,'Non-RPL kelas pagi tidak meminta surat kerja');
 const rows=(await db.query("select jalur,kelas,wajib from public.persyaratan_pmb where jenis='surat_kerja' order by jalur")).rows;
 assert.equal(rows.length,2,'Migrasi ulang tidak menduplikasi syarat');
 assert.ok(rows.every(row=>row.kelas==='karyawan'&&row.wajib));
 await db.exec(`create trigger salin_syarat_uji after insert on public.konfigurasi_pmb
  for each row execute function public.salin_persyaratan_pmb();
  insert into public.konfigurasi_pmb values ('55555555-5555-4555-8555-555555555555','rancangan',null);`);
 const copied=(await db.query("select kelas,wajib from public.persyaratan_pmb where konfigurasi_id='55555555-5555-4555-8555-555555555555'")).rows;
 assert.equal(copied.length,2,'Rancangan baru menyalin kedua syarat kelas malam');
 assert.ok(copied.every(row=>row.kelas==='karyawan'&&row.wajib));
 console.log('Kelas pagi/malam dan surat kerja wajib: lulus.');
}finally{await db.close()}
