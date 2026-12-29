import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const q=(sql,args=[])=>db.query(sql,args);
const admin=id(1),owner=id(2),other=id(3),p=id(4),period=id(5),draft=id(6),s2=id(7);
const become=actor=>q("select set_config('test.uid',$1,false)",[actor]);
const file=(jenis,name)=>({jenis,lokasi:owner+'/drive/'+name,nama:name});
const review=()=>q('select * from berkas_tahap3_pmb($1)',[p]).then(r=>r.rows);

try{
 await db.exec(`
 create role anon; create role authenticated; create role service_role;
 create schema auth; create schema pmb_private; create schema storage;
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table pengguna(id uuid primary key,peran text);
 create function admin_pmb() returns boolean language sql as $$select exists(select 1 from public.pengguna where id=auth.uid() and peran='admin')$$;
 create function calon_pmb_aktif() returns boolean language sql as $$select exists(select 1 from public.pengguna where id=auth.uid() and peran='calon')$$;
 create table konfigurasi_pmb(id uuid primary key,status text,terbit_pada timestamptz);
 create table program_studi(kode text primary key,nama text,jenjang text);
 create table gelombang_pmb(id uuid primary key,nama text);
 create table paket_biaya_pmb(id uuid primary key,konfigurasi_id uuid,kode_prodi text,nama text,kelompok text,kelas text,jalur text,program text,hasil text,gelombang_id uuid,aktif boolean);
 create table persyaratan_pmb(id uuid primary key default gen_random_uuid(),konfigurasi_id uuid,jenis text,nama text,keterangan text,
  jenjang text,jalur text,kelompok text,dasar_seleksi text,kode_prodi text,paket_id uuid,klaim_s2 text,kelas text,format_berkas text[],wajib boolean default true,aktif boolean default true,urutan int);
 create table pendaftaran(id uuid primary key,pengguna_id uuid,kode_prodi text,konfigurasi_id uuid,paket_biaya_id uuid,
  nomor text,nama text,dasar_seleksi text,klaim_biaya_s2 text,status text,mundur_pada timestamptz,asal_sekolah text);
 create table data_awal_pendaftaran(pendaftaran_id uuid primary key,jalur_masuk text,jenis_sekolah text,jurusan_sekolah text,tahun_lulus int,nisn text,nisn_pengganti boolean);
 create table data_kip_pendaftaran(pendaftaran_id uuid,nisn text);
 create table registrasi_lanjutan(pendaftaran_id uuid primary key,jumlah_saudara_kandung int,jenis_pendidikan text,
  jurusan_atau_prodi text,nomor_ijazah text,tahun_lulus int,nama_wali text,telepon_wali text,kelengkapan_s1_pada timestamptz,diperbarui_pada timestamptz default now());
 create table penerbitan_nim_pmb(pendaftaran_id uuid primary key,status_nim text,diaktivasi_pada timestamptz);
 create table berkas_pendaftaran(id uuid primary key default gen_random_uuid(),pendaftaran_id uuid,jenis text,lokasi_berkas text unique,nama_asli text,unique(pendaftaran_id,jenis));
 create table unggahan_drive_pmb(pengguna_id uuid,pendaftaran_id uuid,pengunggah_admin_id uuid,lokasi_berkas text unique,jenis text,mime text,nama_asli text);
 create table storage.objects(bucket_id text,name text,metadata jsonb);
 create function alokasikan_nisn_pengganti_pmb(uuid) returns text language sql as $$select '9999990001'$$;
 create function simpan_registrasi_sebelum_berkas_s1(p uuid,d jsonb) returns void language sql as $$
  insert into public.registrasi_lanjutan(pendaftaran_id,jumlah_saudara_kandung) values(p,(d->>'jumlah_saudara_kandung')::int)
  on conflict(pendaftaran_id) do update set jumlah_saudara_kandung=excluded.jumlah_saudara_kandung
 $$;
 create function aktivasi_nim_sebelum_berkas_s1(p uuid) returns void language plpgsql as $$begin
  if not exists(select 1 from public.registrasi_lanjutan where pendaftaran_id=p) then raise exception 'Simpan data Tahap 3'; end if;
  update public.penerbitan_nim_pmb set diaktivasi_pada=now() where pendaftaran_id=p;
 end $$;
 create function tagih_periode_individual(uuid,integer) returns uuid language sql as $$select null::uuid$$;
 create function terbitkan_tagihan_berkala_paket(uuid) returns uuid language sql as $$select null::uuid$$;
 `);
 await q('insert into pengguna values($1,$4),($2,$5),($3,$5)',[admin,owner,other,'admin','calon']);
 await q("insert into konfigurasi_pmb values($1,'terbit',now())",[period]);
 await db.exec("insert into program_studi values('MR','Manajemen Ritel','S1'),('S2','Magister','S2')");
 await q("insert into pendaftaran(id,pengguna_id,kode_prodi,konfigurasi_id,nomor,nama,status,asal_sekolah) values($1,$3,'MR',$4,'2700001','Calon Uji','diterima','SMA Uji'),($2,$3,'S2',$4,'2700002','Calon S2','diterima','Kampus Uji')",[p,s2,owner,period]);
 await q("insert into data_awal_pendaftaran(pendaftaran_id,jalur_masuk,jenis_sekolah,jurusan_sekolah) values($1,'non_rpl','SMA','IPA')",[p]);
 await q("insert into penerbitan_nim_pmb values($1,'berlaku',null),($2,'berlaku',null)",[p,s2]);
 await db.exec(readFileSync('supabase/migrations/20261229101917_pemeriksaan_berkas_tahap3.sql','utf8'));
 await db.exec('create trigger salin_syarat after insert on konfigurasi_pmb for each row execute function public.salin_persyaratan_pmb()');
 await q("insert into konfigurasi_pmb values($1,'rancangan',null)",[draft]);
 assert.equal((await q('select count(*)::int n from persyaratan_pmb where konfigurasi_id=$1 and tahap=3',[draft])).rows[0].n,3);
 assert.equal((await q("select count(*)::int n from persyaratan_untuk_pilihan_klaim($1,'MR',null,'rapor',null)",[period])).rows[0].n,0);
 await q("update persyaratan_pmb set aktif=false where konfigurasi_id=$1 and jenis='surat_bebas_narkoba'",[period]);
 const foto=file('pas_foto','foto.jpg'),kk=file('kartu_keluarga','kk.pdf'),baru=file('kartu_keluarga','baru.pdf');
 for(const berkas of [foto,kk,baru]){
  await q('insert into unggahan_drive_pmb(pengguna_id,lokasi_berkas,jenis,mime,nama_asli) values($1,$2,$3,$4,$5)',[owner,berkas.lokasi,berkas.jenis,berkas===foto?'image/jpeg':'application/pdf',berkas.nama]);
 }
 await become(other);
 await assert.rejects(review(),/Pendaftaran tidak tersedia/);
 await assert.rejects(q('select * from antrean_berkas_tahap3_pmb()'),/Admin aktif/);
 await become(owner);
 const data={nisn:'1234567890',nama_ayah:'Bapak',nama_ibu:'Ibu',telepon_ayah:'+628123456789',jumlah_saudara_kandung:'0'};
 const simpan=docs=>q('select simpan_registrasi_lanjutan($1,$2)',[p,{...data,berkas_registrasi:docs}]);
 await assert.rejects(simpan([foto]),/Kartu Keluarga/);
 assert.equal((await q('select count(*)::int n from berkas_pendaftaran')).rows[0].n,0);
 await simpan([foto,kk]);
 await q('select aktivasi_nim_pmb($1)',[p]);
 assert((await q('select diaktivasi_pada from penerbitan_nim_pmb where pendaftaran_id=$1',[p])).rows[0].diaktivasi_pada);
 assert.equal((await review()).length,2);
 const awal=(await review()).find(r=>r.jenis==='kartu_keluarga');
 const periksa=(r,status,catatan)=>q('select periksa_berkas_tahap3_pmb($1,$2,$3,$4,$5)',[p,r.berkas_id,r.revisi,status,catatan]);
 await assert.rejects(periksa(awal,'sesuai',''),/Admin aktif/);
 await become(admin);
 assert.equal((await q('select menunggu from antrean_berkas_tahap3_pmb()')).rows[0].menunggu,2);
 await assert.rejects(periksa(awal,'perbaiki',''),/catatan/);
 await periksa(awal,'perbaiki','Unggah foto KK yang lebih jelas.');
 await assert.rejects(periksa(awal,'sesuai',''),/Berkas sudah berubah/);
 await become(owner);
 assert.equal((await review()).find(r=>r.jenis==='kartu_keluarga').status,'perbaiki');
 await q('select kirim_perbaikan_tahap3_pmb($1,$2)',[p,JSON.stringify([baru])]);
 const pengganti=(await review()).find(r=>r.jenis==='kartu_keluarga');
 assert.equal(pengganti.status,'menunggu');assert.equal(pengganti.nama_asli,'baru.pdf');
 assert(pengganti.catatan.includes('lebih jelas'));
 await become(admin);await periksa(pengganti,'sesuai','');
 assert.equal((await review()).find(r=>r.jenis==='kartu_keluarga').status,'sesuai');
 assert((await q('select diaktivasi_pada from penerbitan_nim_pmb where pendaftaran_id=$1',[p])).rows[0].diaktivasi_pada);
 await become(owner);
 await q('select simpan_registrasi_lanjutan($1,$2)',[s2,{jumlah_saudara_kandung:0}]);
 await q('select aktivasi_nim_pmb($1)',[s2]);
 assert.equal((await q("select has_function_privilege('authenticated','tagih_periode_individual(uuid,integer)','execute') x")).rows[0].x,false);
 console.log('PASS Tahap 2/3, draft copy, required upload rollback, S1/S2 activation, access, queue, note, replacement, stale revision and NIM stays active.');
}catch(e){
 console.error({message:e.message,where:e.where,detail:e.detail});
 process.exitCode=1;
}finally{await db.close()}
