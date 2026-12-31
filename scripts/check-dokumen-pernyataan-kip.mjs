import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {PGlite} from '@electric-sql/pglite';
import {PDFDocument} from 'pdf-lib';
import ts from 'typescript';
import vm from 'node:vm';

const db=new PGlite();
const uid='11111111-1111-4111-8111-111111111111';
const pid='22222222-2222-4222-8222-222222222222';
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema pmb_private;create schema storage;
  create table auth.users(id uuid primary key);
  create table public.pengguna(id uuid primary key);
  create table public.konfigurasi_pmb(id uuid primary key,tahun_akademik_mulai integer);
  create table public.program_studi(kode text primary key,nama text,jenjang text);
  create table public.pendaftaran(id uuid primary key,nomor text,nama text,asal_sekolah text,
   kode_prodi text,konfigurasi_id uuid,pengguna_id uuid,status text,mundur_pada timestamptz);
  create table pmb_private.kip_seleksi_pmb(pendaftaran_id uuid primary key,jenis_kip text,
   ditetapkan_pada timestamptz,mundur_pada timestamptz);
  create table pmb_private.kip_portal_pmb(tahun integer,nik text,nomor_kip text);
  create table public.penerbitan_nim_pmb(pendaftaran_id uuid primary key,nim text,status_nim text);
  create table public.data_awal_pendaftaran(pendaftaran_id uuid primary key,nomor_identitas text,
   tempat_lahir text,tanggal_lahir date,alamat_tinggal text);
  create table public.data_kip_pendaftaran(pendaftaran_id uuid primary key,jenis_kelamin text,
   nama_ibu_kandung text,nama_ayah text);
  create table public.registrasi_lanjutan(pendaftaran_id uuid primary key,nama_ibu text,nama_ayah text,
   nama_wali text,alamat_ibu text,alamat_ayah text,desa_kelurahan_ibu text,
   kabupaten_ibu text,provinsi_ibu text);
  create table public.unggahan_drive_pmb(lokasi_berkas text primary key,pengguna_id uuid,
   pendaftaran_id uuid,pengunggah_admin_id uuid,jenis text,mime text);
  create table storage.objects(bucket_id text,name text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
  create function public.admin_pmb() returns boolean language sql stable as $$ select current_setting('test.admin',true)='on' $$;
  create function public.calon_pmb_aktif() returns boolean language sql stable as $$ select current_setting('test.calon',true)='on' $$;
  insert into auth.users values('${uid}');insert into public.pengguna values('${uid}');
  insert into public.konfigurasi_pmb values('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',2027);
  insert into public.program_studi values('TK','Teknik Komputer','S1');
  insert into public.pendaftaran values
   ('${pid}','2700001','Calon KIP','SMA Asal','TK','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','${uid}','diterima',null),
   ('33333333-3333-4333-8333-333333333333','2700002','Tanpa NIM','SMA Asal','TK','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','${uid}','diterima',null);
  insert into pmb_private.kip_seleksi_pmb values('${pid}','reguler',now(),null),
   ('33333333-3333-4333-8333-333333333333','aspirasi',now(),null);
  insert into public.penerbitan_nim_pmb values('${pid}','275510001','berlaku');
  insert into public.data_awal_pendaftaran values('${pid}','1234567890123456','Bantul','2005-05-21','Jl. Rumah');
  insert into public.data_kip_pendaftaran values('${pid}','Laki-laki','Ibu Contoh','Ayah Contoh');
  insert into public.registrasi_lanjutan values('${pid}','Ibu Contoh','Ayah Contoh','','Jl. Ibu','','Desa A','Bantul','DIY');
  insert into pmb_private.kip_portal_pmb values(2027,'1234567890123456','2600012345678901234');
  set test.uid='${uid}';set test.admin='on';set test.calon='off';`);
 await db.exec(readFileSync('supabase/migrations/20261231100000_dokumen_pernyataan_kip.sql','utf8'));
 await db.exec('set role authenticated;');
 const list=(await db.query('select public.data_dokumen_pernyataan_kip_pmb(2027,null) data')).rows[0].data;
 assert.equal(list.length,1);assert.equal(list[0].nim,'275510001');
 await db.exec("reset role;set test.admin='off';set test.calon='on';set role authenticated;");
 const own=(await db.query(`select public.data_dokumen_pernyataan_kip_pmb(null,'${pid}') data`)).rows[0].data;
 assert.equal(own.length,1);
 await assert.rejects(db.query('select public.data_dokumen_pernyataan_kip_pmb(2027,null)'),/Admin/);
 const path=`${uid}/drive/example`;
 await db.exec(`reset role;insert into public.unggahan_drive_pmb values('${path}','${uid}',null,null,'surat_kip_mahasiswa','application/pdf');set role authenticated;`);
 await db.query(`select public.kirim_dokumen_pernyataan_kip_pmb('${pid}','mahasiswa','${path}','pernyataan.pdf')`);
 await db.exec('reset role;');
 const sent=(await db.query(`select status,revisi from public.dokumen_pernyataan_kip_pmb where pendaftaran_id='${pid}'`)).rows[0];
 assert.equal(sent.status,'menunggu');
 await db.exec("set test.admin='on';set test.calon='off';");
 const id=(await db.query(`select id from public.dokumen_pernyataan_kip_pmb where pendaftaran_id='${pid}'`)).rows[0].id;
 await db.exec('set role authenticated;');
 await db.query(`select public.periksa_dokumen_pernyataan_kip_pmb('${id}','${sent.revisi}','perbaiki','Tanda tangan belum ada')`);
 await db.exec('reset role;');
 assert.equal((await db.query(`select status from public.dokumen_pernyataan_kip_pmb where id='${id}'`)).rows[0].status,'perbaiki');

 function loadTs(path,requireFn){const code=ts.transpileModule(readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const module={exports:{}};vm.runInThisContext(`(function(module,exports,require,Buffer,atob){${code}\n})`)(module,module.exports,requireFn,Buffer,atob);return module.exports}
 const require=createRequire(import.meta.url),logo=loadTs('src/lib/logo-utdi-1b.ts',require);
 const lama=loadTs('src/lib/pdf-tidak-mundur-kip.ts',name=>name==='./logo-utdi-1b'?logo:require(name));
 const pdfs=loadTs('src/lib/pdf-pernyataan-kip.ts',name=>name==='./pdf-tidak-mundur-kip'?lama:require(name));
 mkdirSync('tmp/pdfs',{recursive:true});
 for(const j of ['tidak_mundur','mahasiswa','orang_tua']){
  const bytes=await pdfs.pdfPernyataanKip(list,j),doc=await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(),j==='tidak_mundur'?2:1);
  writeFileSync(`tmp/pdfs/surat-kip-${j}-uji.pdf`,bytes);
 }
 console.log('Dokumen KIP: filter NIM, akses calon, unggah, pemeriksaan, dan 3 PDF lulus.');
}catch(e){console.error(e);process.exitCode=1}finally{await db.close()}
