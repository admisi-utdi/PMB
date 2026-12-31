import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {PGlite} from '@electric-sql/pglite';
import ts from 'typescript';
import vm from 'node:vm';
import {PDFDocument} from 'pdf-lib';

const db=new PGlite();
try{
  await db.exec(`create role anon; create role authenticated; create schema auth; create schema pmb_private;
    create table public.program_studi(kode text primary key,nama text);
    create table public.konfigurasi_pmb(id uuid primary key,tahun_akademik_mulai integer);
    create table public.pendaftaran(id uuid primary key,nomor text,nama text,konfigurasi_id uuid,
      status text,mundur_pada timestamptz);
    create table pmb_private.kip_seleksi_pmb(pendaftaran_id uuid primary key,jenis_kip text,
      prodi_dicalonkan text,dicalonkan_pada timestamptz,ditetapkan_pada timestamptz,mundur_pada timestamptz);
    create table pmb_private.kip_portal_pmb(tahun integer,nik text,nomor_kip text);
    create table public.data_awal_pendaftaran(pendaftaran_id uuid primary key,jenis_identitas text,
      nomor_identitas text,tempat_lahir text,tanggal_lahir date);
    create table public.data_kip_pendaftaran(pendaftaran_id uuid primary key,nama_ibu_kandung text);
    create table public.penerbitan_nim_pmb(pendaftaran_id uuid primary key,nim text,status_nim text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
    create function public.admin_pmb() returns boolean language sql stable security definer as $$ select current_setting('test.admin',true)='on' $$;
    insert into public.program_studi values('TK','Teknik Komputer');
    insert into public.konfigurasi_pmb values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',2027);
    insert into public.pendaftaran values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','2700001','Calon Tanpa NIM','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','diperiksa',null),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','2700002','Calon Bernim','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','diterima',null),
      ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','2700003','Calon Mundur','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','diperiksa',now());
    insert into pmb_private.kip_seleksi_pmb values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','reguler','TK',now(),null,null),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','aspirasi','TK',now(),now(),null),
      ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','reguler','TK',now(),null,null);
    insert into pmb_private.kip_portal_pmb values
      (2027,'1234567890123456','2600012345678901234'),
      (2027,'2234567890123456','2600012345678901235');
    insert into public.data_awal_pendaftaran values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','nik','1234567890123456','Bantul','2007-06-30'),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','nik','2234567890123456','Sleman','2006-05-21');
    insert into public.data_kip_pendaftaran values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','Ibu A'),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','Ibu B');
    insert into public.penerbitan_nim_pmb values
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','275510002','berlaku');
    set test.uid='11111111-1111-4111-8111-111111111111'; set test.admin='on';`);
  await db.exec(readFileSync('supabase/migrations/20261231090004_surat_tidak_mundur_kip.sql','utf8'));
  await db.exec('set role authenticated;');
  const daftar=(await db.query('select public.daftar_surat_tidak_mundur_kip_pmb(2027) as data')).rows[0].data;
  assert.deepEqual(daftar.map(x=>x.nama),['Calon Bernim','Calon Tanpa NIM']);
  assert.equal(daftar[1].nim,null);
  assert.equal(daftar[1].nomor_kip,'2600012345678901234');
  await db.exec("reset role; set test.admin='off'; set role authenticated;");
  await assert.rejects(db.query('select public.daftar_surat_tidak_mundur_kip_pmb(2027)'),/hanya untuk Admin/);

  function loadTs(path,requireFn){
    const source=readFileSync(path,'utf8');
    const code=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
    const module={exports:{}};
    const run=vm.runInThisContext(`(function(module,exports,require,Buffer,atob){${code}\n})`);
    run(module,module.exports,requireFn,Buffer,atob);
    return module.exports;
  }
  const logo=loadTs('src/lib/logo-utdi-1b.ts',createRequire(import.meta.url));
  const pdfModule=loadTs('src/lib/pdf-tidak-mundur-kip.ts',name=>name==='./logo-utdi-1b'?logo:createRequire(import.meta.url)(name));
  const bytes=await pdfModule.pdfTidakMundurKip(daftar,2027);
  const dokumen=await PDFDocument.load(bytes);
  assert.equal(dokumen.getPageCount(),4);
  const out=join('tmp','pdfs','surat-tidak-mundur-kip-uji.pdf');
  mkdirSync(join('tmp','pdfs'),{recursive:true});writeFileSync(out,bytes);
  console.log('Surat Tidak Mundur KIP: kelayakan, akses Admin, dan 2 halaman per calon lulus. '+out);
}catch(error){console.error(error instanceof Error?error.message:error);process.exitCode=1;}
finally{await db.close();}
