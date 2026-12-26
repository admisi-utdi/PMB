import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
try{
 await db.exec('create role anon; create role authenticated; create role service_role;');
 await db.exec(readFileSync('supabase/migrations/20261226010000_kuota_otp_pmb.sql','utf8'));
 const ambil=async(kunci,batas)=>(await db.query('select public.ambil_kuota_otp_pmb($1,$2,3600) as boleh',[kunci,batas])).rows[0].boleh;
 assert.equal(await ambil('pengujian-email-a',2),true);
 assert.equal(await ambil('pengujian-email-a',2),true);
 assert.equal(await ambil('pengujian-email-a',2),false);
 assert.equal(await ambil('pengujian-email-b',2),true);
 console.log('Kuota OTP WhatsApp: lulus.');
}finally{await db.close();}
