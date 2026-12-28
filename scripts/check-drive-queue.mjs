import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
const id='11111111-1111-4111-8111-111111111111';
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema pmb_private;
 create function auth.uid() returns uuid language sql as $$select '22222222-2222-4222-8222-222222222222'::uuid$$;
 create function public.petugas_pmb() returns boolean language sql as $$select coalesce(current_setting('test.staff',true),'')='yes'$$;
 create table public.pendaftaran(id uuid primary key);
 create table public.berkas_pendaftaran(id uuid primary key default gen_random_uuid(),pendaftaran_id uuid references pendaftaran(id),lokasi_berkas text);
 create table public.tagihan(id uuid primary key,status text,nominal bigint,pembayar text);
 create table public.riwayat_verifikasi_pembayaran_pmb(tagihan_id uuid,tindakan text,status_sebelum text,status_sesudah text,nomor_referensi_keuangan text,nama_konfirmator_keuangan text,tanggal_bayar date,nominal_dikonfirmasi bigint,catatan text,petugas_id uuid);`);
 await db.exec(readFileSync('supabase/migrations/20261228222704_antrean_drive_dan_tanggal_pembayaran_wib.sql','utf8'));
 const q=(s,a=[])=>db.query(s,a);
 await db.exec('begin');await q('insert into pendaftaran values($1)',[id]);await db.exec('rollback');assert.equal((await q('select count(*)::int n from antrean_penataan_drive_pmb')).rows[0].n,0);
 await q('insert into pendaftaran values($1)',[id]);await q("insert into berkas_pendaftaran(pendaftaran_id,lokasi_berkas) values($1,'calon/drive/unchanged_file_id')",[id]);
 const take=async()=>((await q('select * from ambil_antrean_drive_pmb($1)',[id])).rows[0]);
 const finish=(j,ok)=>q('select selesaikan_antrean_drive_pmb($1,$2,$3,$4) ok',[id,j.kunci,j.versi,ok]);
 let job=await take();assert(job);assert.equal(await take(),undefined,'another worker must not claim leased work');await finish(job,false);
 assert.equal(await take(),undefined,'backoff must prevent immediate retries');assert.equal((await q('select status,percobaan from antrean_penataan_drive_pmb')).rows[0].status,'menunggu');
 await q("update antrean_penataan_drive_pmb set coba_pada=now()-interval '1 second'");job=await take();assert.equal((await q('select percobaan from antrean_penataan_drive_pmb')).rows[0].percobaan,2);
 await q("update antrean_penataan_drive_pmb set terkunci_sampai=now()-interval '1 second'");const recovered=await take();assert.notEqual(recovered.kunci,job.kunci);assert.equal((await finish(job,true)).rows[0].ok,false,'stale lease cannot acknowledge work');
 await q("insert into berkas_pendaftaran(pendaftaran_id,lokasi_berkas) values($1,'calon/drive/new_file_id')",[id]);await finish(recovered,true);
 assert.equal((await q('select status from antrean_penataan_drive_pmb')).rows[0].status,'menunggu','new files during work cannot be lost');job=await take();await finish(job,true);assert.equal(await take(),undefined);
 assert.deepEqual((await q('select lokasi_berkas from berkas_pendaftaran order by lokasi_berkas')).rows.map(x=>x.lokasi_berkas),['calon/drive/new_file_id','calon/drive/unchanged_file_id']);
 for(const role of ['anon','authenticated']){assert.equal((await q("select has_function_privilege($1,'public.ambil_antrean_drive_pmb(uuid)','EXECUTE') ok",[role])).rows[0].ok,false);await db.exec('set role '+role);await assert.rejects(q('select * from antrean_penataan_drive_pmb'),/permission denied/);await db.exec('reset role');}
 assert((await q("select has_function_privilege('service_role','public.ambil_antrean_drive_pmb(uuid)','EXECUTE') ok")).rows[0].ok);
 const boundary=(await q("select ('2026-12-28T22:00:00Z'::timestamptz at time zone 'UTC')::date::text utc,('2026-12-28T22:00:00Z'::timestamptz at time zone 'Asia/Jakarta')::date::text wib")).rows[0];assert.equal(boundary.utc,'2026-12-28');assert.equal(boundary.wib,'2026-12-29');
 await db.exec("set test.staff='yes'");const today=(await q("select (now() at time zone 'Asia/Jakarta')::date::text d")).rows[0].d;
 const pay='33333333-3333-4333-8333-333333333333';await q("insert into tagihan values($1,'belum_bayar',100000,'calon')",[pay]);
 await q("select verifikasi_pembayaran_manual_pmb($1,'TRX-01','Petugas Keuangan',$2,100000,'Transfer sudah dikonfirmasi')",[pay,today]);assert.equal((await q('select status from tagihan')).rows[0].status,'lunas');assert.equal((await q('select tanggal_bayar::text d from riwayat_verifikasi_pembayaran_pmb')).rows[0].d,today);
 await q("update tagihan set status='belum_bayar'");await assert.rejects(q("select verifikasi_pembayaran_manual_pmb($1,'TRX-01','Petugas Keuangan',(now() at time zone 'Asia/Jakarta')::date+1,100000,'Transfer sudah dikonfirmasi')",[pay]),/hari ini \(WIB\)/);
 await db.exec("set test.staff='no'");await assert.rejects(q("select verifikasi_pembayaran_manual_pmb($1,'TRX-01','Petugas Keuangan',$2,100000,'Transfer sudah dikonfirmasi')",[pay,today]),/Hanya admin/);

 // Simulate extension interfaces locally; production uses pg_cron/pg_net/Vault.
 await db.exec(`create schema vault;create schema net;create schema cron;
 create table vault.secrets(id uuid default gen_random_uuid(),name text unique,secret text);
 create view vault.decrypted_secrets as select name,secret as decrypted_secret from vault.secrets;
 create function vault.create_secret(p_secret text,p_name text,p_description text) returns uuid language sql as $$insert into vault.secrets(name,secret) values(p_name,p_secret) returning id$$;
 create table net.http_request_queue(id serial primary key,url text,headers jsonb,body jsonb);
 create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer) returns bigint language sql as $$insert into net.http_request_queue(url,headers,body) values(url,headers,body) returning id::bigint$$;
 create table cron.jobs(name text,schedule text,command text);
 create function cron.schedule(text,text,text) returns bigint language sql as $$insert into cron.jobs values($1,$2,$3);select 1::bigint$$;`);
 const scheduler=readFileSync('supabase/migrations/20261228222747_jadwal_pekerja_drive.sql','utf8').replace(/^\uFEFF/,'').replace(/^create extension.*;\r?$/gm,'').replace("encode(extensions.gen_random_bytes(32),'hex')","repeat('a',64)");
 await db.exec(scheduler);assert.equal((await q('select schedule from cron.jobs')).rows[0].schedule,'* * * * *');
 assert.equal((await q("select otorisasi_pekerja_drive_pmb(repeat('b',64)) ok")).rows[0].ok,false);assert.equal((await q("select otorisasi_pekerja_drive_pmb(repeat('a',64)) ok")).rows[0].ok,true);
 await q('select pmb_private.jalankan_jadwal_drive_pmb()');assert.equal((await q('select count(*)::int n from net.http_request_queue')).rows[0].n,0);
 await q("update antrean_penataan_drive_pmb set status='menunggu'");await q('select pmb_private.jalankan_jadwal_drive_pmb()');assert.equal((await q('select count(*)::int n from net.http_request_queue')).rows[0].n,1);
 for(const role of ['anon','authenticated'])assert.equal((await q("select has_function_privilege($1,'public.otorisasi_pekerja_drive_pmb(text)','EXECUTE') ok",[role])).rows[0].ok,false);
 console.log('PASS transactional queue, rollback, exclusive leases, retry/backoff, interrupted worker recovery, new files during processing, file IDs preserved, role restrictions, WIB midnight boundary, payment today/future/auth checks.');
}finally{await db.close()}
