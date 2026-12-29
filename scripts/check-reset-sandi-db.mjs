import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(),q=(s,a=[])=>db.query(s,a),id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
try{
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table pengguna(id uuid primary key,peran text,aktif boolean);
 create function admin_pmb() returns boolean language sql security definer as $$select exists(select 1 from public.pengguna where id=auth.uid() and peran='admin' and aktif)$$;`);
 for(let n=1;n<=4;n++)await q('insert into pengguna values($1,$2,$3)',[id(n),n===1?'admin':n===2?'operator':'calon',n!==4]);
 await db.exec(readFileSync('supabase/migrations/20261229090027_reset_sandi_calon_oleh_admin.sql','utf8'));
 const start=(actor=1,target=3)=>q("select mulai_reset_sandi_admin_pmb($1,$2,'tautan','Permintaan calon diperiksa') id",[id(actor),id(target)]);
 const log=(await start()).rows[0].id;assert(log);await assert.rejects(start(),/Tunggu 60 detik/);await assert.rejects(start(2),/Admin tidak aktif/);await assert.rejects(start(1,4),/Akun calon tidak aktif/);await assert.rejects(start(1,1),/Akun calon tidak aktif/);
 assert.equal((await q("select has_function_privilege('authenticated','mulai_reset_sandi_admin_pmb(uuid,uuid,text,text)','execute') x")).rows[0].x,false);
 assert.equal((await q("select has_function_privilege('anon','mulai_reset_sandi_admin_pmb(uuid,uuid,text,text)','execute') x")).rows[0].x,false);
 assert.equal((await q("select has_function_privilege('service_role','mulai_reset_sandi_admin_pmb(uuid,uuid,text,text)','execute') x")).rows[0].x,true);
 for(const who of [2,3]){await q("select set_config('test.uid',$1,false)",[id(who)]);await db.exec('set role authenticated');assert.equal((await q('select count(*)::int n from riwayat_reset_sandi_pmb')).rows[0].n,0);await db.exec('reset role')}
 await q("select set_config('test.uid',$1,false)",[id(1)]);await db.exec('set role authenticated');assert.equal((await q('select count(*)::int n from riwayat_reset_sandi_pmb')).rows[0].n,1);await assert.rejects(q("update riwayat_reset_sandi_pmb set status='dibuat'"),/permission denied/);await db.exec('reset role');
 await q("update riwayat_reset_sandi_pmb set waktu=now()-interval '2 minutes'");
 for(let n=10;n<19;n++){await q("insert into pengguna values($1,'calon',true)",[id(n)]);await start(1,n)}
 await assert.rejects(start(),/Batas 10 permintaan/);
 const fields=(await q("select column_name from information_schema.columns where table_name='riwayat_reset_sandi_pmb'")).rows.map(x=>x.column_name);assert(!fields.some(x=>/token|tautan|password|sandi/.test(x)));
 console.log('PASS durable cooldown/hour quota, caller role grants, Admin-only audit RLS, target validation, no stored token or password.');
}catch(e){console.error(e);process.exitCode=1}finally{await db.close()}
