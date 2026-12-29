import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(),q=(s,a=[])=>db.query(s,a),id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
try{
await db.exec(`create role anon;create role authenticated;create schema auth;create schema pmb_private;
create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
create table pengguna(id uuid primary key,peran text,aktif boolean default true);
create function admin_pmb() returns boolean language sql security definer as $$select exists(select 1 from public.pengguna where id=auth.uid() and peran='admin' and aktif)$$;
create table program_studi(kode text primary key,kode_jenjang_nim text,kode_prodi_nim text,kode_fakultas_nim text,nama text);
create table pendaftaran(id uuid primary key,nama text,nomor text,dikirim_pada timestamptz default '2026-12-28T23:30:00Z');
create table penerbitan_nim_pmb(pendaftaran_id uuid,nim text,status_nim text,diterbitkan_pada timestamptz,diaktivasi_pada timestamptz,dilepas_pada timestamptz,alasan_pelepasan text);
create table pmb_private.nim_sebelum_koreksi(nim text,pendaftaran_id uuid,data_lama jsonb,dibuat_pada timestamptz default now());
create table tagihan(id uuid primary key,pendaftaran_id uuid,jenis text,aktif boolean,status text,nominal bigint,urutan integer,divalidasi_pada timestamptz,metode_pelunasan text);
create table koreksi_pilihan_pmb(id uuid primary key,pendaftaran_id uuid,sebelum jsonb,sesudah jsonb,dicatat_pada timestamptz);
insert into program_studi values('MR','5','8','2','Manajemen Ritel'),('IF','5','4','1','Informatika');`);
for(let n=1;n<=3;n++)await q('insert into pengguna values($1,$2,true)',[id(n),n===1?'admin':n===2?'operator':'calon']);
await q("insert into pendaftaran(id,nama,nomor) values($1,'Calon Satu','2700001'),($2,'Calon Dua','2700002')",[id(10),id(11)]);
await q("insert into penerbitan_nim_pmb values($1,'275820001','berlaku',now(),null,null,null),($2,'275821002','dilepas',now(),null,now(),'Mengundurkan diri'),($1,'265820003','berlaku',now(),now(),null,null),($2,'275410001','berlaku',now(),now(),null,null)",[id(10),id(11)]);
await q("insert into pmb_private.nim_sebelum_koreksi(nim,pendaftaran_id,data_lama) values('275820003',$1,'{}')",[id(10)]);
await db.exec(readFileSync('supabase/migrations/20261229065953_audit_urutan_nim_admin.sql','utf8'));
await db.exec(readFileSync('supabase/migrations/20261229071837_riwayat_pendaftaran_audit_nim.sql','utf8'));
await q(`insert into tagihan values
 ($1,$4,'pendaftaran',false,'lunas',100000,1,'2026-12-29T01:00:00Z','manual'),
 ($2,$4,'pendaftaran',true,'lunas',100000,1,'2026-12-29T02:00:00Z','pengalihan'),
 ($3,$4,'kuliah_pertama',true,'lunas',3500000,1,'2026-12-29T03:00:00Z','va')`,[id(20),id(21),id(22),id(10)]);
await q(`insert into koreksi_pilihan_pmb values
 ($1,$4,'{"prodi":"IF"}','{"prodi":"MR"}','2026-12-29T01:30:00Z'),
 ($2,$4,'{"prodi":"MR","nama":"Lama"}','{"prodi":"MR","nama":"Baru"}','2026-12-29T01:40:00Z'),
 ($3,$4,'{}','{"prodi":"MR"}','2026-12-29T01:50:00Z')`,[id(40),id(41),id(42),id(10)]);
const who=n=>q("select set_config('test.uid',$1,false)",[id(n)]),audit=(year=2027,prodi='MR')=>q('select audit_urutan_nim_pmb($1,$2) as data',[year,prodi]);
await who(1);const a=(await audit()).rows[0].data;assert.equal(a.prefix,'27582');assert.equal(a.rekam.length,3);assert(a.rekam.some(r=>r.sumber==='koreksi'));assert(a.rekam.some(r=>r.status==='dilepas'));assert.equal((await audit(2026)).rows[0].data.rekam.length,1);assert.equal((await audit(2027,'IF')).rows[0].data.rekam.length,1);
const r=a.rekam.find(r=>r.status==='berlaku');assert.equal(Date.parse(r.dikirim_pada),Date.parse('2026-12-28T23:30:00Z'));
assert.equal(r.pembayaran_pendaftaran.metode,'pengalihan');assert.equal(Date.parse(r.pembayaran_pendaftaran.divalidasi_pada),Date.parse('2026-12-29T02:00:00Z'));
assert.equal(r.pembayaran_registrasi.metode,'va');assert.equal(r.pindah_prodi.length,1);assert.equal(r.pindah_prodi[0].dari,'Informatika');assert.equal(r.pindah_prodi[0].ke,'Manajemen Ritel');
assert.equal(a.rekam.find(r=>r.status==='dilepas').pembayaran_registrasi,null);
assert.equal(a.rekam.find(r=>r.sumber==='koreksi').pindah_prodi.length,1);
await assert.rejects(audit(1999),/Tahun akademik/);await assert.rejects(audit(2027,'UNKNOWN'),/Prodi/);
for(const n of [2,3]){await who(n);await assert.rejects(audit(),/Admin aktif/)}await who(1);await q('update pengguna set aktif=false where id=$1',[id(1)]);await assert.rejects(audit(),/Admin aktif/);
assert.equal((await q("select has_function_privilege('anon','audit_urutan_nim_pmb(integer,text)','execute') x")).rows[0].x,false);
assert.equal((await q('select count(*)::int n from penerbitan_nim_pmb')).rows[0].n,4);assert.equal((await q('select count(*)::int n from pmb_private.nim_sebelum_koreksi')).rows[0].n,1);
console.log('PASS admin-only read audit, year/prodi isolation, current/released/reserved history, registration date, active payment timestamps/methods, real prodi changes only, validation, no allocation or mutation.');
}catch(e){console.error({message:e.message,where:e.where,detail:e.detail});process.exitCode=1}finally{await db.close()}
