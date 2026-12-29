import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(),q=(s,a=[])=>db.query(s,a),id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
try{
await db.exec(`create role anon;create role authenticated;create schema pmb_private;create schema auth;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create function calon_pmb_aktif() returns boolean language sql as $$select auth.uid() is not null and current_setting('test.inactive',true) is distinct from 'yes'$$;
create table program_studi(kode text primary key,jenjang text);insert into program_studi values('IF','S1'),('MTI','S2');
create table pendaftaran(id uuid primary key,pengguna_id uuid,kode_prodi text default 'IF',status text default 'diterima',mundur_pada timestamptz);
create table data_awal_pendaftaran(pendaftaran_id uuid primary key,nisn text check(nisn is null or nisn ~ '^[0-9]{10}$'));
create table data_kip_pendaftaran(pendaftaran_id uuid primary key,nisn text);
create table registrasi_lanjutan(pendaftaran_id uuid primary key);
create table penerbitan_nim_pmb(pendaftaran_id uuid primary key,diaktivasi_pada timestamptz,status_nim text default 'berlaku');
create function simpan_registrasi_lanjutan(p_pendaftaran uuid,p_data jsonb) returns void language plpgsql as $$begin
 if p_data->>'fail'='true' then raise exception 'Berkas belum lengkap';end if;
 insert into public.registrasi_lanjutan values(p_pendaftaran) on conflict do nothing;
end$$;
create function aktivasi_nim_pmb(p_pendaftaran uuid) returns void language sql as $$update public.penerbitan_nim_pmb set diaktivasi_pada=now() where pendaftaran_id=p_pendaftaran$$;
`);
for(let n=1;n<=24;n++){await q('insert into pendaftaran(id,pengguna_id) values($1,$2)',[id(n),id(n+100)]);await q('insert into data_awal_pendaftaran values($1,$2)',[id(n),n===2?'9999990002':null]);await q('insert into penerbitan_nim_pmb(pendaftaran_id) values($1)',[id(n)]);}
await db.exec(readFileSync('supabase/migrations/20261229003647_nisn_wajib_tahap3_dan_kode_pengganti.sql','utf8'));
await db.exec(readFileSync('supabase/migrations/20261229004440_nisn_hanya_s1_rpl_dan_non_rpl.sql','utf8'));
const who=n=>q("select set_config('test.uid',$1,false)",[id(n+100)]),code=n=>q('select alokasikan_nisn_pengganti_pmb($1) as n',[id(n)]),save=(n,data)=>q('select simpan_registrasi_lanjutan($1,$2)',[id(n),data]);
await who(1);assert.equal((await code(1)).rows[0].n,'9999990001');assert.equal((await code(1)).rows[0].n,'9999990001');
await assert.rejects(code(2),/tidak tersedia/);await assert.rejects(save(1,{}),/NISN 10 angka/);await assert.rejects(save(1,{nisn:'123'}),/NISN 10 angka/);
await assert.rejects(save(1,{nisn:'9999990003',nisn_pengganti:true}),/tidak sesuai/);
await assert.rejects(save(1,{nisn:'9999990001',nisn_pengganti:false}),/Gunakan centang/);
await assert.rejects(save(1,{nisn:'9999990001',nisn_pengganti:true,fail:true}),/Berkas belum lengkap/);
assert.equal((await q('select nisn from data_awal_pendaftaran where pendaftaran_id=$1',[id(1)])).rows[0].nisn,null);
await q('insert into data_kip_pendaftaran values($1,null)',[id(1)]);await save(1,{nisn:'9999990001',nisn_pengganti:true});
assert.equal((await q('select nisn_pengganti from data_awal_pendaftaran where pendaftaran_id=$1',[id(1)])).rows[0].nisn_pengganti,true);
assert.equal((await q('select nisn from data_kip_pendaftaran where pendaftaran_id=$1',[id(1)])).rows[0].nisn,'9999990001');
await q('select aktivasi_nim_pmb($1)',[id(1)]);await save(1,{nisn:'0012345678',nisn_pengganti:false});
assert.equal((await q('select nisn from data_awal_pendaftaran where pendaftaran_id=$1',[id(1)])).rows[0].nisn,'0012345678');assert.equal((await code(1)).rows[0].n,'9999990001');
await who(3);assert.equal((await code(3)).rows[0].n,'9999990003');await assert.rejects(q('select aktivasi_nim_pmb($1)',[id(3)]),/Lengkapi NISN/);
await db.exec("set test.inactive='yes'");await assert.rejects(code(3),/tidak tersedia/);await db.exec("set test.inactive='no'");
const codes=[];for(let n=4;n<=24;n++){await who(n);codes.push((await code(n)).rows[0].n)}assert.equal(new Set(codes).size,21);
assert.equal((await q("select has_function_privilege('anon','alokasikan_nisn_pengganti_pmb(uuid)','execute') x")).rows[0].x,false);
assert.equal((await q("select has_table_privilege('authenticated','pmb_private.nisn_pengganti','select') x")).rows[0].x,false);
await q("insert into pendaftaran(id,pengguna_id,kode_prodi) values($1,$2,'MTI')",[id(26),id(126)]);await q('insert into data_awal_pendaftaran(pendaftaran_id) values($1)',[id(26)]);await q('insert into penerbitan_nim_pmb(pendaftaran_id) values($1)',[id(26)]);await who(26);await assert.rejects(code(26),/tidak digunakan untuk S2/);await save(26,{});await q('select aktivasi_nim_pmb($1)',[id(26)]);assert.equal((await q('select nisn from data_awal_pendaftaran where pendaftaran_id=$1',[id(26)])).rows[0].nisn,null);
console.log('PASS S2 without NISN and allocation denied;  required NISN, leading zero, stable unique automatic codes, collision skip, owner/inactive/anon guards, tamper rejection, transactional rollback, KIP sync, activation gate, real NISN replacement.');
}finally{await db.close()}
