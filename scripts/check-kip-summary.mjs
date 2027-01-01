import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema pmb_private;
 create function auth.uid() returns uuid language sql as $$select '10000000-0000-4000-8000-000000000001'::uuid$$;
 create function public.admin_pmb() returns boolean language sql as $$select current_setting('test.admin',true)='true'$$;
 create table public.pendaftaran(id integer primary key,rincian_biaya jsonb default '{}');
 create table pmb_private.kip_calon_terdaftar(id integer primary key,tahun integer,status text,hasil_pembiayaan text,mundur_pada timestamptz);
 create table pmb_private.kip_seleksi_pmb(pendaftaran_id integer primary key,mundur_pada timestamptz,ditetapkan_pada timestamptz,dicalonkan_pada timestamptz);
 set test.admin='true';`);
 await db.exec(readFileSync('supabase/releases/kip_kartu_rekap_20270101.sql','utf8'));
 assert.equal((await db.query('select public.kip_kartu_rekap(2027) as data')).rows[0].data.total,0);
 await db.exec(`insert into public.pendaftaran(id) select generate_series(1,7);
 insert into pmb_private.kip_calon_terdaftar(id,tahun,status,hasil_pembiayaan) select generate_series(1,7),2027,'dikirim','menunggu';
 update pmb_private.kip_calon_terdaftar set tahun=2026 where id=7;
 update pmb_private.kip_calon_terdaftar set hasil_pembiayaan='tidak_lolos' where id=4;
 update pmb_private.kip_calon_terdaftar set mundur_pada=now() where id=5;
 update public.pendaftaran set rincian_biaya='{"verifikasi_tarif_kip":"menunggu"}' where id=6;
 insert into pmb_private.kip_seleksi_pmb(pendaftaran_id,dicalonkan_pada,ditetapkan_pada) values(2,now(),null),(3,now(),now()),(5,now(),now());`);
 const r=(await db.query('select public.kip_kartu_rekap(2027) as data')).rows[0].data;
 assert.deepEqual(r,{total:6,seleksi:1,dicalonkan:1,ditetapkan:1,tidak_lolos:2,mundur:1});
 await db.exec("set test.admin='false'");
 await assert.rejects(db.query('select public.kip_kartu_rekap(2027)'),/Hanya Admin/);
 console.log('Kartu rekap KIP: hitungan, tahun, prioritas status, dan akses lulus.');
}finally{await db.close()}

