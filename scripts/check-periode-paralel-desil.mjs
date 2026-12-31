import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
try{
 await db.exec(`create schema pmb_private;
 create table public.konfigurasi_pmb(id uuid primary key,nama text,tahun_akademik_mulai integer,
 semester_masuk text,status text,mulai date,selesai date,kelompok_periode_id uuid,terbit_pada timestamptz);
 create unique index satu_periode_terbit on public.konfigurasi_pmb(status) where status='terbit';
 create table public.pengaturan_prodi(konfigurasi_id uuid,dibuka boolean,biaya_daftar integer,seleksi text[],cara_kuliah text[]);
 create table public.program_studi(kode text primary key,jenjang text);
 create table public.paket_biaya_pmb(id uuid primary key,jalur text);
 create table public.nomor_urut_pmb(tahun_akademik_mulai integer primary key,nomor_terakhir integer);
 create table public.pendaftaran(id uuid primary key,konfigurasi_id uuid,kode_prodi text,paket_biaya_id uuid,nomor text);
 create table public.persyaratan_pmb(jenis text,nama text);
 create function public.admin_pmb() returns boolean language sql as $$select true$$;
 create function public.koreksi_pembiayaan_kip_pmb(p_admin uuid,p_pendaftaran uuid,p_paket uuid,p_data jsonb,p_alasan text)
 returns void language plpgsql as $$declare v_desil text:=p_data->>'desil'; begin
 if v_desil !~ '^[1-4]$' then raise exception 'Konfirmasikan Desil 1 sampai 4 berdasarkan berkas'; end if;
 end $$;
 insert into public.konfigurasi_pmb values
 ('00000000-0000-4000-8000-000000000001','Ganjil',2027,'ganjil','terbit','2026-11-01','2027-08-31','00000000-0000-4000-8000-000000000011',now()),
 ('00000000-0000-4000-8000-000000000002','Genap',2026,'genap','rancangan','2027-01-01','2027-03-31','00000000-0000-4000-8000-000000000011',null);
 insert into public.pengaturan_prodi values('00000000-0000-4000-8000-000000000002',true,100000,array['rapor'],array['tatap_muka']);
 insert into public.program_studi values('IF','S1'),('MTI','S2');
 insert into public.paket_biaya_pmb values('00000000-0000-4000-8000-000000000021','rpl'),('00000000-0000-4000-8000-000000000022','non_rpl');`);
 await db.exec(readFileSync('supabase/migrations/20270101090000_desil_kip_dan_periode_paralel.sql','utf8'));
 await db.exec('create trigger nomori_pendaftaran_pmb before insert on public.pendaftaran for each row execute function public.nomori_pendaftaran_pmb()');
 await db.query("update public.konfigurasi_pmb set semester_masuk='genap' where id='00000000-0000-4000-8000-000000000002'");
 const groups=(await db.query('select kelompok_periode_id from public.konfigurasi_pmb order by id')).rows;
 assert.notEqual(groups[0].kelompok_periode_id,groups[1].kelompok_periode_id);
 await db.query("select public.terbitkan_pmb('00000000-0000-4000-8000-000000000002')");
 const periods=(await db.query("select status from public.konfigurasi_pmb order by id")).rows;
 assert.deepEqual(periods.map(p=>p.status),['terbit','terbit']);
 await db.query("insert into public.pendaftaran(id,konfigurasi_id,kode_prodi,paket_biaya_id) values('00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000002','IF','00000000-0000-4000-8000-000000000021')");
 await assert.rejects(db.query("insert into public.pendaftaran(id,konfigurasi_id,kode_prodi,paket_biaya_id) values('00000000-0000-4000-8000-000000000032','00000000-0000-4000-8000-000000000002','IF','00000000-0000-4000-8000-000000000022')"),/Semester genap hanya tersedia/);
 await db.query("select public.koreksi_pembiayaan_kip_pmb(null,null,null,'{\"desil\":\"5\"}'::jsonb,null)");
 await assert.rejects(db.query("select public.koreksi_pembiayaan_kip_pmb(null,null,null,'{\"desil\":\"7\"}'::jsonb,null)"),/Desil 1 sampai 6/);
 console.log('PASS: dua periode terbit, S1 RPL genap, non-RPL ditolak, Desil 5 diterima dan 7 ditolak');
}finally{await db.close()}
