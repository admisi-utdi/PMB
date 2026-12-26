import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const admin='11111111-1111-4111-8111-111111111111';
const calon='22222222-2222-4222-8222-222222222222';
const id='33333333-3333-4333-8333-333333333333';
const versi='44444444-4444-4444-8444-444444444444';
const query=(sql,params=[])=>db.query(sql,params);
const uid=async(user)=>db.exec(`reset role;set test.uid='${user}';set role authenticated;`);

try{
 await db.exec(`
  create role authenticated;create role anon;create schema auth;
  create function auth.uid() returns uuid language sql stable as
   $$select nullif(current_setting('test.uid',true),'')::uuid$$;
  create table public.pengguna(id uuid primary key,peran text,aktif boolean);
  create function public.petugas_pmb() returns boolean language sql stable security definer as
   $$select exists(select 1 from public.pengguna where id=auth.uid() and peran in ('admin','operator') and aktif)$$;
  create function public.calon_pmb_aktif() returns boolean language sql stable security definer as
   $$select exists(select 1 from public.pengguna where id=auth.uid() and peran='calon' and aktif)$$;
  create table public.program_studi(kode text primary key,nama text,jenjang text);
  create table public.konfigurasi_pmb(id uuid primary key,status text,semester_masuk text);
  create table public.pengaturan_prodi(konfigurasi_id uuid,kode_prodi text,dibuka boolean,seleksi text[],cara_kuliah text[]);
  create table public.paket_biaya_pmb(id uuid primary key,konfigurasi_id uuid,kode_prodi text,nama text,kelompok text,jalur text,kelas text,cara_kuliah text,aktif boolean);
  create table public.persyaratan_pmb(jenis text,nama text,wajib boolean);
  create table public.pendaftaran(id uuid primary key,pengguna_id uuid,konfigurasi_id uuid,kode_prodi text,nomor text,nama text,telepon text,asal_sekolah text,
   status text,dasar_seleksi text,cara_kuliah text,paket_biaya_id uuid,rincian_biaya jsonb,gelombang_id uuid,
   seleksi_terverifikasi boolean,alumni_terverifikasi boolean,alumni_utdi boolean,cara_bayar_s2 text,
   klaim_biaya_s2 text,kategori_biaya_s2 text,verifikasi_biaya_s2 boolean,sks_anvullen int);
  create table public.tagihan(id uuid primary key default gen_random_uuid(),pendaftaran_id uuid,jenis text,nominal bigint,
   status text default 'belum_bayar',jatuh_tempo timestamptz,pembayar text default 'calon');
  create table public.penerbitan_nim_pmb(pendaftaran_id uuid primary key,nim text,id_drive text,nama_berkas text);
  create table public.registrasi_lanjutan(pendaftaran_id uuid primary key,nama_ayah text,nama_ibu text,
   jenis_pendidikan text,nama_institusi text,jurusan_atau_prodi text);
  create table public.berkas_pendaftaran(pendaftaran_id uuid,jenis text);
  create table public.riwayat_pendaftaran(pendaftaran_id uuid,status text,catatan text,petugas_id uuid);
  create function public.persyaratan_untuk_pilihan(uuid,text,uuid,text) returns setof public.persyaratan_pmb
   language sql stable as $$select * from public.persyaratan_pmb where false$$;
  create function public.hitung_biaya_pmb(uuid,text) returns jsonb language sql stable as
   $$select jsonb_build_object('biaya_daftar',100000,'tagihan_pertama',4000000,'gelombang_id',null)$$;
  create function public.simulasi_potongan_spa(uuid,text,text,boolean) returns jsonb language sql stable as
   $$select '{"menunggu_verifikasi":false}'::jsonb$$;
  create function public.hitung_biaya_s2(uuid,text,text,text) returns jsonb language sql stable as
   $$select jsonb_build_object('biaya_daftar',100000,'tagihan_pertama',6000000)$$;
  create function public.hitung_paket_biaya_pmb(uuid,integer) returns jsonb language sql stable as
   $$select jsonb_build_object('biaya_daftar',100000,'tagihan_pertama',4000000)$$;
  create function public.simpan_registrasi_lanjutan(uuid,jsonb) returns void language plpgsql as
   $$begin insert into public.registrasi_lanjutan(pendaftaran_id,nama_ayah,nama_ibu,jenis_pendidikan,nama_institusi,jurusan_atau_prodi)
   values($1,$2->>'nama_ayah',$2->>'nama_ibu',$2->>'jenis_pendidikan',$2->>'nama_institusi',$2->>'jurusan_atau_prodi');end$$;
  alter table public.tagihan enable row level security;
  create policy baca_tagihan on public.tagihan for select to authenticated using(true);
  alter table public.penerbitan_nim_pmb enable row level security;
  create policy baca_penerbitan_nim_pmb on public.penerbitan_nim_pmb for select to authenticated using(true);
  grant select on public.tagihan,public.penerbitan_nim_pmb to authenticated;
  grant select on public.pendaftaran to authenticated;
 `);
 await db.exec(readFileSync('supabase/migrations/20261226170000_alur_calon_aktivasi_nim.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20261226171000_koreksi_pilihan_pendaftar.sql','utf8'));
 await query('insert into public.pengguna values ($1,\'admin\',true),($2,\'calon\',true)',[admin,calon]);
 await query("insert into public.program_studi values ('IF','Informatika','S1'),('BD','Bisnis Digital','S1')");
 await query('insert into public.konfigurasi_pmb values ($1,\'terbit\',\'ganjil\')',[versi]);
 await query("insert into public.pengaturan_prodi values ($1,'IF',true,array['rapor'],array['tatap_muka']),($1,'BD',true,array['rapor'],array['tatap_muka'])",[versi]);
 await query('insert into public.pendaftaran(id,pengguna_id,konfigurasi_id,kode_prodi,nomor,nama,telepon,asal_sekolah,status,dasar_seleksi,cara_kuliah,rincian_biaya,alumni_utdi) values ($1,$2,$3,\'IF\',\'2700001\',\'Calon Uji\',\'08123456789\',\'SMA Uji\',\'dikirim\',\'rapor\',\'tatap_muka\',\'{}\',false)',[id,calon,versi]);
 await query("insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo) values ($1,'pendaftaran',100000,now()-interval '1 day')",[id]);
 await uid(calon);
 assert.equal((await query('select count(*)::int as n from public.tagihan')).rows[0].n,0);
 await uid(admin);
 await query("select public.koreksi_pilihan_pmb($1,'BD','rapor','tatap_muka',null,'Calon Uji','08123456789','SMA Uji','Dialihkan sesuai hasil pemeriksaan prodi')",[id]);
 assert.equal((await query('select kode_prodi from public.pendaftaran where id=$1',[id])).rows[0].kode_prodi,'BD');
 assert.equal((await query('select count(*)::int as n from public.koreksi_pilihan_pmb')).rows[0].n,1);
 await query("select public.koreksi_pilihan_pmb($1,'BD','rapor','tatap_muka',null,'Calon Uji Baru','08123456789','SMA Uji','Koreksi ejaan nama calon berdasarkan identitas')",[id]);
 assert.equal((await query('select nama from public.pendaftaran where id=$1',[id])).rows[0].nama,'Calon Uji Baru');
 await db.exec('reset role');
 await query("update public.pendaftaran set status='diterima' where id=$1",[id]);
 assert.equal((await query('select jatuh_tempo>now() as berlaku from public.tagihan where pendaftaran_id=$1',[id])).rows[0].berlaku,true);
 await uid(calon);
 assert.equal((await query('select count(*)::int as n from public.tagihan')).rows[0].n,1);
 await db.exec('reset role');
 await query("insert into public.penerbitan_nim_pmb values ($1,'NIM123456','drive-id','bukti.pdf')",[id]);
 await uid(calon);
 assert.equal((await query('select count(*)::int as n from public.penerbitan_nim_pmb')).rows[0].n,0);
 await assert.rejects(query('select public.aktivasi_nim_pmb($1)',[id]),/Lengkapi data/);
 await query("select public.simpan_registrasi_lanjutan($1,$2)",[id,{nama_ayah:'Ayah Uji',nama_ibu:'Ibu Uji',jenis_pendidikan:'SMA',nama_institusi:'SMA Uji',jurusan_atau_prodi:'IPA'}]);
 await query('select public.aktivasi_nim_pmb($1)',[id]);
 assert.equal((await query('select nim from public.penerbitan_nim_pmb')).rows[0].nim,'NIM123456');
 console.log('Alur calon: koreksi prodi, tagihan setelah diterima, tenggat, dan aktivasi NIM lulus.');
}finally{await db.close()}
