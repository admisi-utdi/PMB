import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();const admin='11111111-1111-4111-8111-111111111111',op='22222222-2222-4222-8222-222222222222',calon='33333333-3333-4333-8333-333333333333';
try{
await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema pmb_private;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('aal',coalesce(nullif(current_setting('test.aal',true),''),'aal1'))$$;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',raw_app_meta_data jsonb default '{}',created_at timestamptz default now());
create table auth.mfa_factors(id uuid default gen_random_uuid(),user_id uuid,status text);
create table public.pengguna(id uuid primary key,nama text,peran text default 'calon',aktif boolean default true,email_pendaftaran text,whatsapp text,jenis_kelamin text,persetujuan_data_pada timestamptz,dibuat_pada timestamptz);
create table public.tantangan_akun_pmb(id uuid primary key,terpakai_pada timestamptz,akun_dibuat_pada timestamptz);
create table public.penerbitan_nim_pmb(id uuid primary key);
`);
await db.exec(readFileSync('supabase/migrations/20261226010000_kuota_otp_pmb.sql','utf8'));
await db.query("insert into pengguna(id,peran) values($1,'admin'),($2,'operator'),($3,'calon')",[admin,op,calon]);
await db.exec(readFileSync('supabase/migrations/20261228144312_keamanan_akun_dan_unggahan.sql','utf8'));
const uid=async(id,aal='aal1')=>{await db.query("select set_config('test.uid',$1,false),set_config('test.aal',$2,false)",[id,aal])};
await uid(admin);assert((await db.query('select admin_pmb() v')).rows[0].v); // existing owner never locked before setup
await uid(op);assert((await db.query('select petugas_pmb() v')).rows[0].v);assert(!(await db.query('select admin_pmb() v')).rows[0].v);
await db.query("insert into auth.mfa_factors(user_id,status) values($1,'verified')",[admin]);
await uid(admin);assert(!(await db.query('select admin_pmb() v')).rows[0].v);
await uid(admin,'aal2');assert((await db.query('select admin_pmb() v')).rows[0].v);
await db.query('delete from auth.mfa_factors where user_id=$1',[admin]);await uid(admin);assert(!(await db.query('select admin_pmb() v')).rows[0].v); // cannot remove factor to bypass
await db.query('update pengguna set aktif=false where id=$1',[op]);await uid(op,'aal2');assert(!(await db.query('select petugas_pmb() v')).rows[0].v);
assert(!(await db.query('select ambil_kuota_unggah_pmb($1,100) v',[op])).rows[0].v);
for(let i=0;i<60;i++)assert((await db.query('select ambil_kuota_unggah_pmb($1,100) v',[calon])).rows[0].v);
assert(!(await db.query('select ambil_kuota_unggah_pmb($1,100) v',[calon])).rows[0].v);
await db.exec('create trigger test_user after insert on auth.users for each row execute function public.buat_pengguna_pmb()');
await assert.rejects(db.query('insert into auth.users(id,email,raw_user_meta_data) values(gen_random_uuid(),$1,$2)',['test@example.test',{full_name:'No bypass'}]),/belum lengkap/);
const cid='44444444-4444-4444-8444-444444444444';await db.query('insert into tantangan_akun_pmb values($1,now(),null)',[cid]);
const data={full_name:'Calon QA',jenis_kelamin:'L',whatsapp:'+628123456789',persetujuan_data:true,tantangan_akun_id:cid};
await db.query('insert into auth.users(id,email,raw_user_meta_data) values(gen_random_uuid(),$1,$2)',['test@example.test',data]);
await assert.rejects(db.query('insert into auth.users(id,email,raw_user_meta_data) values(gen_random_uuid(),$1,$2)',['other@example.test',data]),/tidak valid/);
await db.query('insert into auth.users(id,email,raw_app_meta_data) values(gen_random_uuid(),$1,$2)',['admin-created@example.test',{pmb_dibuat_admin:true}]);
assert(!(await db.query("select has_function_privilege('authenticated','public.ambil_kuota_unggah_pmb(uuid,bigint)','EXECUTE') v")).rows[0].v);
await db.exec(`create schema storage;create table storage.objects(id uuid default gen_random_uuid(),bucket_id text);alter table storage.objects enable row level security;grant usage on schema storage to authenticated;grant insert on storage.objects to authenticated;create policy base_upload on storage.objects for insert to authenticated with check(true);
alter table tantangan_akun_pmb alter column id set default gen_random_uuid();alter table tantangan_akun_pmb add column angka_1 integer,add column angka_2 integer,add column kedaluwarsa_pada timestamptz default now()+interval '5 minutes';`);
await db.exec(readFileSync('supabase/migrations/20261228145648_unggahan_harus_melalui_validasi_server.sql','utf8'));
await db.exec('set role authenticated');await assert.rejects(db.query("insert into storage.objects(bucket_id) values('berkas-pmb')"),/row-level security/);await db.query("insert into storage.objects(bucket_id) values('other-bucket')");await db.exec('reset role');
for(let i=0;i<100;i++)await db.query('select buat_tantangan_akun_pmb()');await assert.rejects(db.query('select buat_tantangan_akun_pmb()'),/Terlalu banyak/);
console.log('PASS new storage writes require server validation; challenge quota bounded.');
console.log('PASS migration: no owner lockout before enrollment, MFA aal1/aal2/persistent enforcement, operator role, inactive, 60-upload quota, signup validation/replay/admin exception.');
}catch(e){console.error(e.message);process.exitCode=1}finally{await db.close()}
