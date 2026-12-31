import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const id='11111111-1111-4111-8111-111111111111';
try{
  await db.exec(`create role anon; create role authenticated; create schema auth; create schema pmb_private;
    create table public.pengguna(id uuid primary key);
    create table public.program_studi(kode text primary key,nama text,jenjang text);
    create table public.konfigurasi_pmb(id uuid primary key,tahun_akademik_mulai integer unique);
    create table public.pendaftaran(id uuid primary key,nomor text,nama text,konfigurasi_id uuid,
      kode_prodi text,mundur_pada timestamptz,hasil_pembiayaan text);
    create table public.data_kip_pendaftaran(pendaftaran_id uuid primary key,nisn text);
    create table public.data_awal_pendaftaran(pendaftaran_id uuid primary key,nisn text,nomor_identitas text);
    create table public.berkas_pendaftaran(id uuid primary key,pendaftaran_id uuid,jenis text);
    create table pmb_private.kip_periksa_berkas_pmb(berkas_id uuid primary key,status text);
    create table pmb_private.kip_portal_pmb(tahun integer,nik text,nama text,nisn text,desil text,kartu_kip text,
      primary key(tahun,nik));
    create table pmb_private.kip_penilaian_portal(tahun integer,nik text,jenis_kip text,primary key(tahun,nik));
    create table pmb_private.kip_seleksi_pmb(pendaftaran_id uuid primary key,jenis_kip text,prodi_dicalonkan text,
      ditetapkan_pada timestamptz,mundur_pada timestamptz,dicalonkan_pada timestamptz);
    create view pmb_private.kip_calon_terdaftar as
      select p.id,p.nomor,p.nama,p.kode_prodi,p.mundur_pada,p.hasil_pembiayaan,k.tahun_akademik_mulai as tahun,
      a.nomor_identitas as nik from public.pendaftaran p join public.konfigurasi_pmb k on k.id=p.konfigurasi_id
      join public.data_kip_pendaftaran d on d.pendaftaran_id=p.id
      left join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
    create function public.admin_pmb() returns boolean language sql stable security definer as $$ select current_setting('test.admin',true)='on' $$;
    grant usage on schema auth to authenticated;
    grant execute on function auth.uid() to authenticated;
    insert into public.pengguna values ('${id}'); insert into public.program_studi values ('IF','Informatika','S1');
    insert into public.konfigurasi_pmb values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',2027);
    insert into public.pendaftaran(id,nomor,nama,konfigurasi_id,kode_prodi,hasil_pembiayaan) values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','2700001','Calon Ditetapkan','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','IF','lolos'),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','2700002','Calon Aspirasi','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','IF','lolos');
    insert into public.data_kip_pendaftaran values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','0012345678'),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','0012345679');
    insert into public.data_awal_pendaftaran(pendaftaran_id,nomor_identitas) values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','1111111111111111'),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','3333333333333333');
    insert into pmb_private.kip_portal_pmb values
      (2027,'1111111111111111','Reguler Lolos','0012345678','Desil 3','KIP1'),
      (2027,'2222222222222222','Reguler Belum PMB','0012345677','Desil 6',null),
      (2027,'3333333333333333','Aspirasi Lolos','0012345679',null,null),
      (2027,'4444444444444444','Aspirasi Belum PMB','0012345676',null,null),
      (2027,'5555555555555555','Jenis Belum Diatur','0012345675','Desil 2','KIP5');
    insert into pmb_private.kip_penilaian_portal values
      (2027,'2222222222222222','reguler'),(2027,'4444444444444444','aspirasi');
    insert into pmb_private.kip_seleksi_pmb values
      ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','reguler','IF',now(),null,now()),
      ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','aspirasi','IF',now(),null,now());
    set test.uid='${id}'; set test.admin='on';`);
  await db.exec(readFileSync('supabase/migrations/20261231090000_berita_acara_verval_kip.sql','utf8'));
  await db.exec('set role authenticated;');
  const reguler=(await db.query("select public.rekap_ba_verval_kip_pmb(2027,'reguler') as hasil")).rows[0].hasil;
  assert.deepEqual(reguler.prioritas,[[1,0,1,0,2],[1,0,0,0,1]]);
  assert.equal(reguler.jenis_belum_diatur,1);
  assert.equal(reguler.belum_akreditasi,1);
  const aspirasi=(await db.query("select public.rekap_ba_verval_kip_pmb(2027,'aspirasi') as hasil")).rows[0].hasil;
  assert.deepEqual(aspirasi.prioritas,[[0,0,0,0,2],[0,0,0,0,1]]);
  assert.deepEqual(aspirasi.belum_terklasifikasi,[2,1]);
  await db.exec(`reset role; insert into public.berkas_pendaftaran values
    ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','cccccccc-cccc-4ccc-8ccc-cccccccccccc','kip_pasca_penghasilan_sktm');
    insert into pmb_private.kip_periksa_berkas_pmb values
    ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','sesuai'); set role authenticated;`);
  const aspirasiBukti=(await db.query("select public.rekap_ba_verval_kip_pmb(2027,'aspirasi') as hasil")).rows[0].hasil;
  assert.deepEqual(aspirasiBukti.prioritas,[[0,0,0,1,2],[0,0,0,1,1]]);
  assert.deepEqual(aspirasiBukti.belum_terklasifikasi,[1,0]);
  await db.query('select public.simpan_akreditasi_prodi_kip_pmb($1,$2)',[2027,[{kode_prodi:'IF',kategori:'B',revisi:null}]]);
  const rekapSesudah=(await db.query("select public.rekap_ba_verval_kip_pmb(2027,'reguler') as hasil")).rows[0].hasil;
  assert.deepEqual(rekapSesudah.akreditasi,[1,0,1,0]);
  const lampiran=(await db.query("select public.lampiran_ba_verval_kip_pmb(2027,'reguler') as peserta")).rows[0].peserta;
  assert.equal(lampiran.length,2);
  assert.equal(lampiran[0].status,'Ya');assert.equal(lampiran[0].nisn,'0012345678');
  assert.equal(lampiran[1].status,'Tidak');assert.equal(lampiran[1].keterangan,'Belum mendaftar PMB UTDI');
  await db.exec("reset role; set test.admin='off'; set role authenticated;");
  await assert.rejects(db.query("select public.rekap_ba_verval_kip_pmb(2027,'reguler')"),/hanya untuk Admin/);
  await assert.rejects(db.query("select public.lampiran_ba_verval_kip_pmb(2027,'reguler')"),/hanya untuk Admin/);
  console.log('BA Verval: hitungan otomatis, lampiran, akreditasi, dan akses Admin lulus.');
}catch(error){console.error(error instanceof Error?error.message:error);process.exitCode=1;}
finally{await db.close();}

