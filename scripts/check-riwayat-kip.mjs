import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db = new PGlite();
const sql = (query,params=[]) => db.query(query,params);
const hasil = async (query,params) => (await sql(query,params)).rows[0].h;
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12,'0');
const [admin,calon,konfigurasi,periode,daftar] = [1,2,3,4,5].map(id);
const nik = '0123456789000001';
const waktu1='2027-02-12T09:00:00+07:00', waktu2='2027-02-18T10:30:00+07:00';
const muat = file => db.exec(readFileSync('supabase/migrations/'+file+'.sql','utf8'));
const masuk = async uid => {
 await db.exec('reset role');
 await sql("select set_config('test.uid',$1,false)",[uid]);
 await db.exec('set role authenticated');
};

try {
 await db.exec('create role anon; create role authenticated; create role service_role; create schema pmb_private; create schema auth;');
 await db.exec(readFileSync('scripts/fixtures/paket-matriks-schema.sql','utf8'));
 await db.exec(`
  alter table pendaftaran add primary key(id);
  alter table konfigurasi_pmb add primary key(id);
  alter table program_studi add primary key(kode);
  create function auth.uid() returns uuid language sql as $$select current_setting('test.uid',true)::uuid$$;
  create function public.admin_pmb() returns boolean language sql as $$select auth.uid()='${admin}'::uuid$$;
  create function public.calon_pmb_aktif() returns boolean language sql as $$select auth.uid()='${calon}'::uuid$$;
  grant usage on schema auth,pmb_private to authenticated;
  create table pengguna(id uuid primary key);
  create table data_awal_pendaftaran(pendaftaran_id uuid primary key,jenis_identitas text,nomor_identitas text);
  create table data_kip_pendaftaran(pendaftaran_id uuid primary key,kode_prodi_2 text);
  create table penerbitan_nim_pmb(pendaftaran_id uuid primary key,nim text,status_nim text);
  create table berkas_pendaftaran(id uuid primary key,pendaftaran_id uuid,jenis text,nama_asli text,lokasi_berkas text);
  create table persyaratan_pmb(id uuid primary key default gen_random_uuid(),konfigurasi_id uuid,
   tahap integer not null check(tahap in (2,3)),jenis text,nama text,keterangan text default '',
   kelompok text,format_berkas text[] default array['application/pdf'],wajib boolean,aktif boolean default true,urutan integer);
  insert into pengguna values('${admin}'),('${calon}');
  insert into konfigurasi_pmb(id,nama,status,tahun_akademik_mulai,kelompok_periode_id)
   values('${konfigurasi}','TA Uji','terbit',2027,'${periode}');
  insert into program_studi(kode,nama,jenjang) values('IF','Informatika','S1'),('SI','Sistem Informasi','S1');
 `);
 for (const file of [
  '20261229210000_seleksi_dan_berkas_kip','20261229212000_detail_dan_biaya_daftar_kip',
  '20261229213000_antrean_terpadu_kip','20261229220000_dua_tabel_seleksi_kip',
  '20261229233817_kecocokan_prodi_web_kip','20261230054242_penjadwalan_seleksi_kip',
  '20261230080000_kuota_kip_pmb','20261230120001_seleksi_kip_riwayat',
 ]) await muat(file);

 const portal = (rev,jadwal,catatan='Hasil awal',hasilLama='lulus') =>
  hasil("select simpan_penilaian_portal_kip(2027,$1,$2,null,88,$3,$4,$5) h",[nik,rev,jadwal,hasilLama,catatan]);
 const baris = async tabel => (await hasil("select daftar_pencocokan_kip_pmb(2027,'',0,0,'semua') h"))[tabel][0];
 const riwayat = () => hasil('select pmb_private.riwayat_wawancara_portal(2027,$1) h',[nik]);
 const nilai = (rev,jenis,prodi=null,keluar=false,catatan='Lulus wawancara kedua') =>
  hasil("select simpan_penilaian_kip_pmb($1,$2,88,$3,'lulus',$4,$5,$6,$7) h",[daftar,rev,waktu2,catatan,jenis,prodi,keluar]);
 const legacy = rev => hasil("select simpan_seleksi_kip_pmb($1,$2,88,$3,'lulus','Catatan','IF') h",[daftar,rev,waktu2]);
 await masuk(admin);
 await sql('select impor_portal_kip_pmb(2027,$1,true)',[JSON.stringify([{
  nik, nomor_kip:'0123456789000000001', nama:'Calon uji',prodi_1:'IF',prodi_2:'SI',
 }])]);

 // Entri pertama boleh disertai hasil. Revisi catatan pada jadwal yang sama bukan penjadwalan ulang.
 const awal = await portal(null,waktu1);
 assert.equal((await baris('impor')).hasil_wawancara,'lulus');
 const edit = await portal(awal,waktu1,'Catatan revisi');
 await assert.rejects(portal(edit,null),/pengganti/);
 const ulang = await portal(edit,waktu2,'Catatan revisi','lulus');
 await assert.rejects(portal(edit,waktu1),/berubah/);
 const aktif = await baris('impor');
 assert.equal(aktif.hasil_wawancara,'belum');
 assert.equal(aktif.catatan,'');
 assert.equal(aktif.nilai_tpa,88);
 await masuk(calon);
 await assert.rejects(riwayat(),/permission denied/);
 await assert.rejects(portal(ulang,waktu1),/Admin/);
 await db.exec('reset role');
 const riwayatLama = await riwayat();
 assert.equal(riwayatLama.length,1);
 assert.equal(riwayatLama[0].hasil_lama,'lulus');
 assert.equal(riwayatLama[0].catatan_lama,'Catatan revisi');
 assert.equal(Date.parse(riwayatLama[0].jadwal_lama),Date.parse(waktu1));

 // NIK cocok. Hasil lama pindah ke riwayat saja.
 await db.exec(`
  insert into pendaftaran(id,pengguna_id,konfigurasi_id,kode_prodi,nomor,nama,telepon,asal_sekolah,dasar_seleksi,
   cara_kuliah,status,rincian_biaya,kelompok_periode_id,hasil_pembiayaan)
  values('${daftar}','${calon}','${konfigurasi}','IF','UJI1','Calon uji','+628111111111','Sekolah','rapor',
   'tatap_muka','dikirim','{}','${periode}','menunggu');
  insert into data_awal_pendaftaran values('${daftar}','nik','${nik}');
  insert into data_kip_pendaftaran(pendaftaran_id,kode_prodi_2) values('${daftar}','SI');
 `);
 assert.deepEqual(await riwayat(),[]);
 await masuk(calon);
 const status = await hasil('select status_seleksi_kip_calon_pmb() h');
 assert.equal(status.wawancara_ulang,true);
 assert.equal(status.hasil_wawancara,'belum');
 assert.equal(Date.parse(status.jadwal_wawancara),Date.parse(waktu2));
 await assert.rejects(nilai(null,'reguler','IF'),/Admin/);
 await masuk(admin);
 const cocok = await baris('pmb');
 const jadwal = (await hasil('select daftar_jadwal_kip_pmb(2027) h'))[0];
 assert.equal(jadwal.riwayat.length,1);
 assert.equal(jadwal.riwayat[0].catatan_lama,'Catatan revisi');
 await assert.rejects(portal(ulang,waktu2),/pencocokan berubah/);
 await assert.rejects(sql("select simpan_penilaian_kip_pmb($1,$2,88,$3,'belum','','reguler','IF')",[daftar,cocok.revisi,waktu2]),/wawancara lulus/);
 await assert.rejects(nilai(cocok.revisi,null,'IF'),/jenis KIP/);
 await assert.rejects(legacy(cocok.revisi),/jenis KIP/);
 await db.exec(`reset role; begin; update pendaftaran set rincian_biaya='{"verifikasi_tarif_kip":"menunggu"}';`);
 await masuk(admin);
 await assert.rejects(nilai(cocok.revisi,'aspirasi','IF'),/keluar dari seleksi/);
 await db.exec('rollback');
 await masuk(admin);
 const dicalonkan = await nilai(cocok.revisi,'aspirasi','IF');
 await assert.rejects(nilai(dicalonkan,null),/jenis KIP/);
 await assert.rejects(nilai(dicalonkan,'aspirasi',null,true,'  '),/alasan/);
 await nilai(dicalonkan,'aspirasi',null,true,'Mundur atas permintaan calon');
 await db.exec('reset role');
 const akhir = (await sql('select catatan,alasan_mundur,jenis_kip from pmb_private.kip_seleksi_pmb')).rows[0];
 assert.deepEqual(akhir,{catatan:'Lulus wawancara kedua',alasan_mundur:'Mundur atas permintaan calon',jenis_kip:'aspirasi'});
 console.log('PASS riwayat wawancara sebelum dan sesudah NIK cocok, jenis pencalonan, verifikasi tarif, alasan mundur.');
} finally { await db.close(); }
