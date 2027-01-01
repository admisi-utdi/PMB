import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import * as baris from '../src/lib/baris-xlsx.ts';
import {PGlite} from '@electric-sql/pglite';
import ts from 'typescript';
import vm from 'node:vm';
import {strFromU8,unzipSync} from 'fflate';

const db=new PGlite();
try{
  await db.exec(`create role anon; create role authenticated; create schema auth; create schema pmb_private;
    create table public.pengguna(id uuid primary key);
    create table public.program_studi(kode text primary key,nama text);
    create table public.konfigurasi_pmb(id uuid primary key,tahun_akademik_mulai integer);
    create table public.pendaftaran(id uuid primary key,nomor text,nama text,konfigurasi_id uuid,
      kode_prodi text,status text,hasil_pembiayaan text,mundur_pada timestamptz,telepon text);
    create table pmb_private.kip_seleksi_pmb(pendaftaran_id uuid primary key,jenis_kip text,
      ditetapkan_pada timestamptz,mundur_pada timestamptz);
    create table public.penerbitan_nim_pmb(pendaftaran_id uuid primary key,nim text,status_nim text,diterbitkan_pada timestamptz);
    create table public.data_awal_pendaftaran(pendaftaran_id uuid primary key,nomor_identitas text,tempat_lahir text,
      tanggal_lahir date,alamat_tinggal text,provinsi_tinggal text,kabupaten_tinggal text,
      kecamatan_tinggal text,desa_kelurahan_tinggal text,email text);
    create table public.data_kip_pendaftaran(pendaftaran_id uuid primary key,nama_ibu_kandung text,jenis_kelamin text,
      dusun text,rt text,rw text);
    create table public.registrasi_lanjutan(pendaftaran_id uuid primary key,nama_ibu text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
    create function public.admin_pmb() returns boolean language sql stable security definer as $$ select current_setting('test.admin',true)='on' $$;
    insert into public.pengguna values ('11111111-1111-4111-8111-111111111111');
    insert into public.program_studi values ('TK','Teknik Komputer');
    insert into public.konfigurasi_pmb values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',2027);
    insert into public.pendaftaran values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','2700001','Calon Diterima','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','TK','diterima','lolos',null,'+628123456789'),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','2700002','Belum NIM','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','TK','diterima','lolos',null,'+628123456780'),
      ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','2700003','Sudah Mundur','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','TK','diterima','lolos',now(),'+628123456781');
    insert into pmb_private.kip_seleksi_pmb values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','reguler',now(),null),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','reguler',now(),null),
      ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','reguler',now(),null);
    insert into public.penerbitan_nim_pmb values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','275510001','berlaku',now()),
      ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','275510003','berlaku',now());
    insert into public.data_awal_pendaftaran values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','1234567890123456','Bantul','2007-06-30',
       'Jalan Contoh 1','DI Yogyakarta','Bantul','Banguntapan','Banguntapan','calon@example.org');
    insert into public.data_kip_pendaftaran values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Ibu Contoh','P','Contoh','001','002');
    set test.uid='11111111-1111-4111-8111-111111111111'; set test.admin='on';`);
  await db.exec(readFileSync('supabase/migrations/20261231090002_bulk_rekening_kip.sql','utf8'));
  await db.exec('set role authenticated;');
  let hasil=(await db.query('select public.bulk_rekening_kip_pmb(2027) as data')).rows[0].data;
  assert.equal(hasil.peserta.length,1);
  assert.equal(hasil.peserta[0].nama,'Calon Diterima');
  assert.equal(hasil.peserta[0].nama_ibu,'Ibu Contoh');
  assert.equal(hasil.peserta[0].kode_pos,'55198');
  assert.equal(hasil.nspts,'');
  await db.query("select public.simpan_nspts_bulk_rekening_kip_pmb('KODE-RESMI')");
  hasil=(await db.query('select public.bulk_rekening_kip_pmb(2027) as data')).rows[0].data;
  assert.equal(hasil.nspts,'KODE-RESMI');
  assert.equal(hasil.peserta[0].nspts,'KODE-RESMI');
  await db.exec("reset role; set test.admin='off'; set role authenticated;");
  await assert.rejects(db.query('select public.bulk_rekening_kip_pmb(2027)'),/hanya untuk Admin/);
  await assert.rejects(db.query("select public.simpan_nspts_bulk_rekening_kip_pmb('X')"),/hanya untuk Admin/);

  const source=readFileSync('src/lib/xlsx-bulk-rekening-kip.ts','utf8');
  const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const module={exports:{}};
  const require=createRequire(import.meta.url);
  vm.runInNewContext(code,{module,exports:module.exports,require:id=>id==='./baris-xlsx'?baris:require(id)});
  const {kolomBulkRekeningKip,dataBulkRekeningKip,xlsxBulkRekeningKip}=module.exports;
  assert.equal(kolomBulkRekeningKip.length,18);
  const row=dataBulkRekeningKip(hasil.peserta[0],1);
  assert.equal(row.length,18);
  assert.equal(row[2],'1234567890123456');
  assert.equal(row[4],'30/06/2007');
  assert.equal(row[16],'55198');
  const files=unzipSync(xlsxBulkRekeningKip(hasil.peserta));
  const sheet=strFromU8(files['xl/worksheets/sheet1.xml']);
  assert.match(sheet,/NAMA IBU KANDUNG/);
  assert.match(sheet,/KODE-RESMI/);
  assert.match(sheet,/1234567890123456/);
  console.log('Bulk Rekening KIP: kelayakan, akses Admin, NSPTS, dan 18 kolom XLSX lulus.');
}catch(error){console.error(error instanceof Error?error.message:error);process.exitCode=1;}
finally{await db.close();}

