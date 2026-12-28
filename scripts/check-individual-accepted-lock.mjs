import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();const id='11111111-1111-4111-8111-111111111111';
try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema pmb_private;
 create function auth.uid() returns uuid language sql as $$select '22222222-2222-4222-8222-222222222222'::uuid$$;
 create function public.admin_pmb() returns boolean language sql as $$select coalesce(current_setting('test.admin',true),'')='yes'$$;
 create table pendaftaran(id uuid primary key,mundur_pada timestamptz,status text,hasil_pembiayaan text,rincian_biaya jsonb);
 create table tagihan(id uuid primary key,pendaftaran_id uuid,jenis text,status text,nomor_keuangan text,dikirim_keuangan_pada timestamptz);
 create table pmb_private.memo_tarif_individual(pendaftaran_id uuid primary key,dokumen bytea,harga_sebelum jsonb,admin_id uuid,alasan text);
 create table riwayat_pendaftaran(pendaftaran_id uuid,status text,catatan text,petugas_id uuid);
 create function pmb_private.tagihan_pertama_individual(p pendaftaran) returns void language plpgsql as $$begin raise exception 'Accepted tariff must remain locked';end$$;
 `);
 const base=readFileSync('supabase/migrations/20261228102430_biaya_individual_pmb.sql','utf8');await db.exec(base.slice(base.indexOf('create function pmb_private.rincian_individual'),base.indexOf('create function pmb_private.tagihan_pertama_individual')));
 await db.exec(readFileSync('supabase/migrations/20261228224755_kunci_biaya_khusus_setelah_diterima.sql','utf8').replace('revoke all on function public.tetapkan_tarif_individual(uuid,text,boolean,jsonb,text) from public,anon,authenticated;',''));
 const components=[{nama:'SPP',basis:'semester',nominal:600000},{nama:'IPI',basis:'sekali',nominal:200000},{nama:'Dana kemahasiswaan',basis:'sekali',nominal:100000}],memo=Buffer.from('%PDF-1.4\nValid fixture\n%%EOF').toString('base64');
 const save=(three=true,parts=components)=>db.query("select tetapkan_biaya_khusus_calon($1,'bulanan',$2,$3,$4,'Memo Rektor untuk biaya khusus')",[id,three,parts,memo]);
 await db.exec("set test.admin='yes'");await db.query("insert into pendaftaran values($1,null,'diterima','langsung','{\"tagihan_pertama\":4250000}')",[id]);await assert.rejects(save(),/terkunci setelah calon diterima/);assert.equal((await db.query('select count(*)::int n from pmb_private.memo_tarif_individual')).rows[0].n,0);assert.equal((await db.query('select rincian_biaya from pendaftaran')).rows[0].rincian_biaya.tagihan_pertama,4250000);
 await db.query("update pendaftaran set status='dikirim'");await save();let harga=(await db.query('select rincian_biaya h from pendaftaran')).rows[0].h;assert.equal(harga.tagihan_pertama,600000);assert.equal(harga.semester_1,900000);assert.equal(harga.individual.komponen[0].nominal,600000);
 await db.exec('delete from pmb_private.memo_tarif_individual');await db.query("update pendaftaran set rincian_biaya='{}'");await save(false,[components[0]]);harga=(await db.query('select rincian_biaya h from pendaftaran')).rows[0].h;assert.equal(harga.tagihan_pertama,100000);
 await db.exec('delete from pmb_private.memo_tarif_individual');await db.query("update pendaftaran set rincian_biaya='{}'");await save(true,[components[0]]);harga=(await db.query('select rincian_biaya h from pendaftaran')).rows[0].h;assert.equal(harga.tagihan_pertama,300000);
 await db.exec("set test.admin='no'");await assert.rejects(save(),/Hanya admin/);assert.equal((await db.query("select has_function_privilege('anon','public.tetapkan_biaya_khusus_calon(uuid,text,boolean,jsonb,text,text)','EXECUTE') v")).rows[0].v,false);
 console.log('PASS accepted status locked on server, no memo or tariff changed, monthly 1/3 math, once-only additions, semester total, admin/anon restrictions.');
}finally{await db.close()}
