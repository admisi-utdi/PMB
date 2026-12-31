import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
try{
  await db.exec(`create role anon; create role authenticated; create schema auth; create schema pmb_private;
    create table public.program_studi(kode text primary key,nama text,jenjang text);
    create table public.konfigurasi_pmb(id uuid primary key,tahun_akademik_mulai integer);
    create table public.pendaftaran(id uuid primary key,nomor text,nama text,konfigurasi_id uuid,
      kode_prodi text,status text,hasil_pembiayaan text,mundur_pada timestamptz);
    create table pmb_private.kip_seleksi_pmb(pendaftaran_id uuid primary key,jenis_kip text,
      ditetapkan_pada timestamptz,mundur_pada timestamptz);
    create table public.penerbitan_nim_pmb(pendaftaran_id uuid primary key,nim text,status_nim text,
      diterbitkan_pada timestamptz,diaktivasi_pada timestamptz);
    create table public.akreditasi_prodi_kip_pmb(tahun integer,kode_prodi text,kategori text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
    create function public.admin_pmb() returns boolean language sql stable security definer as $$ select current_setting('test.admin',true)='on' $$;
    insert into public.program_studi values ('IF','Informatika','S1');
    insert into public.konfigurasi_pmb values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',2027);
    insert into public.akreditasi_prodi_kip_pmb values (2027,'IF','B');
    insert into public.pendaftaran values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','2700001','NIM Belum Aktif','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','IF','diterima','lolos',null),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','2700002','Belum Diterima','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','IF','diperiksa','lolos',null),
      ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','2700003','NIM Dilepas','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','IF','diterima','lolos',null),
      ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','2700004','Belum NIM','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','IF','diterima','lolos',null),
      ('ffffffff-ffff-4fff-8fff-ffffffffffff','2700005','Non KIP','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','IF','diterima','langsung',null);
    insert into pmb_private.kip_seleksi_pmb values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','reguler',now(),null),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','reguler',now(),null),
      ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','aspirasi',now(),null),
      ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','aspirasi',now(),null),
      ('ffffffff-ffff-4fff-8fff-ffffffffffff','reguler',now(),null);
    insert into public.penerbitan_nim_pmb values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','275510001','berlaku',now(),null),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','275510002','berlaku',now(),now()),
      ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','275510003','dilepas',now(),now()),
      ('ffffffff-ffff-4fff-8fff-ffffffffffff','275510005','berlaku',now(),now());
    set test.uid='11111111-1111-4111-8111-111111111111'; set test.admin='on';`);
  await db.exec(readFileSync('supabase/migrations/20261231090001_lampiran_sk_kip.sql','utf8'));
  await db.exec('set role authenticated;');
  const hasil=(await db.query('select public.lampiran_sk_kip_pmb(2027) as peserta')).rows[0].peserta;
  assert.equal(hasil.length,1);
  assert.equal(hasil[0].nama,'NIM Belum Aktif');
  assert.equal(hasil[0].nim,'275510001');
  assert.equal(hasil[0].akreditasi,'B');
  assert.deepEqual((await db.query('select public.lampiran_sk_kip_pmb(2026) as peserta')).rows[0].peserta,[]);
  await db.exec("reset role; set test.admin='off'; set role authenticated;");
  await assert.rejects(db.query('select public.lampiran_sk_kip_pmb(2027)'),/hanya untuk Admin/);
  console.log('Lampiran SK KIP: syarat penerimaan dan NIM serta akses Admin lulus.');
}catch(error){console.error(error instanceof Error?error.message:error);process.exitCode=1;}
finally{await db.close();}

