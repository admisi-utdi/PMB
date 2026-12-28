import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite();
const p='10000000-0000-4000-8000-000000000001', user='20000000-0000-4000-8000-000000000001', lain='20000000-0000-4000-8000-000000000002';
const rpl='10000000-0000-4000-8000-000000000002', s2='10000000-0000-4000-8000-000000000003', lama='10000000-0000-4000-8000-000000000004';
const q=(sql,args=[])=>db.query(sql,args);
const identitas=async id=>{await db.exec('reset role');await q("select set_config('test.uid',$1,false)",[id]);await db.exec('set role authenticated')};
const aktivasi=id=>q('select public.aktivasi_nim_pmb($1)',[id]);
const simpan=(id,data)=>q('select public.simpan_registrasi_lanjutan($1,$2)',[id,data]);
const dok=(jenis,lokasi)=>({jenis,lokasi,nama:jenis+'.pdf'});
const foto=dok('pas_foto',user+'/drive/foto'),kk=dok('kartu_keluarga',user+'/kartu_keluarga/kk.pdf'),surat=dok('surat_bebas_narkoba',user+'/drive/surat');
const dasar={nama_ayah:'Ayah Uji',nama_ibu:'Ibu Uji',jumlah_saudara_kandung:'0'};
try{
 await db.exec(`
 create role authenticated; create role anon; create schema auth; create schema storage;
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create function public.calon_pmb_aktif() returns boolean language sql as $$select auth.uid() is not null$$;
 create table konfigurasi_pmb(id uuid primary key default gen_random_uuid(),status text);
 create table persyaratan_pmb(konfigurasi_id uuid,jenis text,nama text,keterangan text,jenjang text,jalur text,kelompok text,format_berkas text[],wajib boolean,aktif boolean default true,urutan int,paket_id uuid,kode_prodi text,dasar_seleksi text,kelas text);
 create table program_studi(kode text primary key,jenjang text);
 create table pendaftaran(id uuid primary key,pengguna_id uuid,kode_prodi text,status text,asal_sekolah text,mundur_pada timestamptz);
 create table data_awal_pendaftaran(pendaftaran_id uuid primary key,jalur_masuk text,jenis_sekolah text,jurusan_sekolah text,tahun_lulus int);
 create table registrasi_lanjutan(pendaftaran_id uuid primary key,nomor_ijazah text,tahun_lulus int,nama_institusi text,jenis_pendidikan text,jurusan_atau_prodi text);
 create table penerbitan_nim_pmb(pendaftaran_id uuid primary key,status_nim text,diaktivasi_pada timestamptz);
 create table berkas_pendaftaran(pendaftaran_id uuid,jenis text,lokasi_berkas text unique,nama_asli text,primary key(pendaftaran_id,jenis));
 create table unggahan_drive_pmb(lokasi_berkas text primary key,pengguna_id uuid,jenis text,mime text,nama_asli text,pendaftaran_id uuid);
 create table storage.objects(bucket_id text,name text,metadata jsonb);
 create function public.simpan_registrasi_lanjutan(uuid,jsonb) returns void language sql security definer as $$
  insert into public.registrasi_lanjutan(pendaftaran_id,nama_institusi,jenis_pendidikan,jurusan_atau_prodi)
  values($1,$2->>'nama_institusi',$2->>'jenis_pendidikan',$2->>'jurusan_atau_prodi')
  on conflict(pendaftaran_id) do update set nama_institusi=excluded.nama_institusi
 $$;
 create function public.aktivasi_nim_pmb(uuid) returns void language sql security definer as $$
  update public.penerbitan_nim_pmb set diaktivasi_pada=coalesce(diaktivasi_pada,now()) where pendaftaran_id=$1
 $$;
 insert into konfigurasi_pmb(status) values ('terbit'),('rancangan');
 insert into persyaratan_pmb(konfigurasi_id,jenis,jenjang,jalur,kelompok,wajib)
  select id,'pas_foto','S1','non_rpl','kip',true from konfigurasi_pmb where status='terbit';
 insert into program_studi values ('IF','S1'),('MTI','S2');
 `);
 for(const [id,kode,jalur,aktif] of [[p,'IF','non_rpl',false],[rpl,'IF','rpl',false],[s2,'MTI','non_rpl',false],[lama,'IF','non_rpl',true]]){
  await q("insert into pendaftaran values($1,$2,$3,'diterima','SMA Uji',null)",[id,user,kode]);
  await q("insert into data_awal_pendaftaran values($1,$2,'SMA','IPA',2026)",[id,jalur]);
  await q("insert into penerbitan_nim_pmb values($1,'berlaku',case when $2 then now() end)",[id,aktif]);
 }
 await q("insert into berkas_pendaftaran values($1,'pas_foto',$2,'lama.png')",[p,foto.lokasi]);
 await q("insert into unggahan_drive_pmb values($1,$2,'surat_bebas_narkoba','application/pdf','surat.pdf',null)",[surat.lokasi,user]);
 await q("insert into storage.objects values('berkas-pmb',$1,'{\"mimetype\":\"application/pdf\",\"size\":2000}')",[kk.lokasi]);
 await db.exec(readFileSync('supabase/migrations/20261228002715_registrasi_s1_dan_pas_foto.sql','utf8'));
 assert.deepEqual((await q('select wajib,kelompok from persyaratan_pmb')).rows,[{wajib:false,kelompok:null},{wajib:false,kelompok:null}]);
 await identitas(user);
 await assert.rejects(aktivasi(p),/Lengkapi dan simpan/);
 await assert.rejects(simpan(p,dasar),/minimal satu nomor/);
 await assert.rejects(simpan(p,{...dasar,ayah_meninggal:true,ibu_meninggal:true}),/nomor telepon\/WhatsApp wali/);
 await assert.rejects(simpan(p,{...dasar,telepon_ibu:'+62812345678',berkas_registrasi:[surat]}),/Kartu Keluarga/);
 await assert.rejects(simpan(p,{...dasar,telepon_ibu:'+62812345678',berkas_registrasi:[{...kk,lokasi:lain+'/kartu_keluarga/kk.pdf'},surat]}),/belum terunggah/);
 const wali={...dasar,ayah_meninggal:true,ibu_meninggal:true,nama_wali:'Wali Uji',telepon_wali:'+62812345678',berkas_registrasi:[kk,surat]};
 await simpan(p,wali);
 await simpan(p,wali);
 await aktivasi(p);
 await aktivasi(lama);
 await simpan(rpl,{});
 await simpan(s2,{});
 await aktivasi(rpl);
 await aktivasi(s2);
 await assert.rejects(q("select public.aktivasi_nim_sebelum_berkas_s1($1)",[p]),/permission denied/);
 await identitas(lain);
 await assert.rejects(aktivasi(p),/belum dapat/);
 await assert.rejects(simpan(p,wali),/tidak tersedia/);
 await db.exec('reset role');
 const row=(await q('select * from registrasi_lanjutan where pendaftaran_id=$1',[p])).rows[0];
 assert.equal(row.nama_wali,'Wali Uji');
 assert.equal(row.nama_institusi,'SMA Uji');
 assert.equal((await q('select count(*)::int as jumlah from berkas_pendaftaran where pendaftaran_id=$1',[p])).rows[0].jumlah,3);
 assert.equal((await q('select pendaftaran_id from unggahan_drive_pmb where lokasi_berkas=$1',[surat.lokasi])).rows[0].pendaftaran_id,p);
 assert((await q('select diaktivasi_pada from penerbitan_nim_pmb where pendaftaran_id=$1',[p])).rows[0].diaktivasi_pada);
 console.log('Lulus: pas foto opsional, pakai ulang foto, wali, berkas pribadi, retry, aktivasi, RPL/S2, dan akses pemilik.');
}finally{await db.close()}
