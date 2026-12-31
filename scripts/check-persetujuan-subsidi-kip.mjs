import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const admin=id(1),calon=id(2),lain=id(3),konfig=id(4),gelombang=id(5),paket=id(6),subsidi=id(7);
const q=(sql,args=[])=>db.query(sql,args);
const one=async(sql,args)=>(await q(sql,args)).rows[0];
const aktor=async siapa=>q("select set_config('test.uid',$1,false)",[siapa]);

try{
 await db.exec(`create role anon; create role authenticated; create schema auth; create schema pmb_private;
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create function public.admin_pmb() returns boolean language sql stable as $$select auth.uid()='${admin}'::uuid$$;
 create function public.calon_pmb_aktif() returns boolean language sql stable as $$select auth.uid() is not null and auth.uid()<>'${admin}'::uuid$$;
 create table public.program_studi(kode text,jenjang text);
 insert into public.program_studi values('IF','S1');
 create table public.paket_biaya_pmb(id uuid,konfigurasi_id uuid,kelompok text,kelas text,jalur text);
 insert into public.paket_biaya_pmb values('${paket}','${konfig}','kip','reguler','non_rpl'),('${subsidi}','${konfig}','kip','reguler','non_rpl');
 create table public.pendaftaran(id uuid primary key,pengguna_id uuid,konfigurasi_id uuid,kode_prodi text,gelombang_id uuid,
  paket_biaya_id uuid,hasil_pembiayaan text,rincian_biaya jsonb,status text,mundur_pada timestamptz,sks_anvullen integer,diterima_pada timestamptz);
 create table public.data_awal_pendaftaran(pendaftaran_id uuid,pembiayaan_diminati text);
 create table public.riwayat_pendaftaran(pendaftaran_id uuid,status text,catatan text,petugas_id uuid);
 create table public.tagihan(pendaftaran_id uuid,jenis text);
 create view public.tagihan_aktif_pmb as select * from public.tagihan;
 create function pmb_private.harga_subsidi_kip(public.pendaftaran) returns jsonb language sql stable as
  $$select jsonb_build_object('paket_id','${subsidi}','tagihan_pertama',500000,'biaya_berkala',500000,'bulan_awal',1,'kemahasiswaan',0)$$;
 create function pmb_private.hitung_biaya_gelombang(uuid,text,uuid) returns jsonb language sql stable as
  $$select '{"tagihan_pertama":4200000,"biaya_berkala":600000}'::jsonb$$;
 set test.uid='${admin}';`);
 const migration=readFileSync('supabase/migrations/20261231025141_persetujuan_subsidi_kip.sql','utf8');
 await db.exec(migration.split('-- Antrean Kelola KIP')[0]);
 const buat=async n=>{
  const p=id(n);
  await q(`insert into public.pendaftaran values($1,$2,$3,'IF',$4,$5,'menunggu',
   '{"verifikasi_tarif_kip":"menunggu","biaya_daftar":0}'::jsonb,'diperiksa',null,null,null)`,[p,calon,konfig,gelombang,paket]);
  await q('insert into public.data_awal_pendaftaran values($1,$2)',[p,'KIP']);
  return p;
 };
 const p1=await buat(10);
 await q('select public.verifikasi_tarif_kip($1,$2,$3)',[p1,'subsidi','Berkas dan hasil seleksi diperiksa']);
 let row=await one('select rincian_biaya,hasil_pembiayaan,paket_biaya_id from public.pendaftaran where id=$1',[p1]);
 assert.equal(row.rincian_biaya.persetujuan_subsidi_kip,'menunggu');
 assert.equal(row.rincian_biaya.tagihan_pertama,500000);
 assert.equal(row.hasil_pembiayaan,'tidak_lolos');
 assert.equal(row.paket_biaya_id,subsidi);
 await assert.rejects(q("update public.pendaftaran set status='diterima' where id=$1",[p1]),/menyetujui.*Subsidi/i);
 await aktor(lain);
 await assert.rejects(q('select public.jawab_subsidi_kip($1,true)',[p1]),/query returned no rows|no rows/i);
 await aktor(calon);
 await q('select public.jawab_subsidi_kip($1,true)',[p1]);
 await assert.rejects(q('select public.jawab_subsidi_kip($1,false)',[p1]),/tidak lagi menunggu/i);
 await aktor(admin);
 await q("update public.pendaftaran set status='diterima' where id=$1",[p1]);
 assert.equal((await one('select status from public.pendaftaran where id=$1',[p1])).status,'diterima');

 const p2=await buat(11);
 await q('select public.verifikasi_tarif_kip($1,$2,$3)',[p2,'subsidi','Berkas dan hasil seleksi diperiksa']);
 await aktor(calon);
 await q('select public.jawab_subsidi_kip($1,false)',[p2]);
 await aktor(admin);
 await assert.rejects(q("update public.pendaftaran set status='diterima' where id=$1",[p2]),/menyetujui.*Subsidi/i);
 await q('select public.verifikasi_tarif_kip($1,$2,$3)',[p2,'normal','Calon menolak subsidi, pindah Mandiri']);
 row=await one('select rincian_biaya,hasil_pembiayaan,paket_biaya_id from public.pendaftaran where id=$1',[p2]);
 assert.equal(row.rincian_biaya.verifikasi_tarif_kip,'normal');
 assert.equal(row.rincian_biaya.persetujuan_subsidi_kip,'ditolak');
 assert.equal(row.rincian_biaya.tagihan_pertama,4200000);
 assert.equal(row.paket_biaya_id,null);
 await q("update public.pendaftaran set status='diterima' where id=$1",[p2]);
 assert.equal((await one('select pembiayaan_diminati from public.data_awal_pendaftaran where pendaftaran_id=$1',[p2])).pembiayaan_diminati,'Mandiri');
 assert.equal((await one('select count(*)::int jumlah from public.riwayat_pendaftaran where pendaftaran_id=$1',[p2])).jumlah,3);
 console.log('Persetujuan Subsidi 500: bersedia, menolak, pengalihan dan penguncian penerimaan lulus.');
}finally{await db.close()}

