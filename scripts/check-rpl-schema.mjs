import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db = new PGlite();
try {
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as
      $$ select coalesce(nullif(current_setting('test.jwt', true), '')::jsonb, '{}'::jsonb) $$;
    create schema pmb_private;
    create schema storage; create table storage.objects(bucket_id text,name text,metadata jsonb default '{"mimetype":"application/pdf"}'::jsonb);
    create table public.pengguna(id uuid primary key, peran text not null, aktif boolean not null default true,
      constraint pengguna_peran_check check(peran in ('admin','operator','calon')));
    create function public.petugas_pmb() returns boolean language sql stable as
      $$ select exists(select 1 from public.pengguna where id=auth.uid() and peran in ('admin','operator') and aktif) $$;
    create function public.admin_pmb() returns boolean language sql stable as
      $$ select exists(select 1 from public.pengguna where id=auth.uid() and peran='admin' and aktif) $$;
    create table public.program_studi(kode text primary key,nama text not null);
    create table public.konfigurasi_pmb(id uuid primary key,tahun_akademik_mulai integer,semester_masuk text);
    create table public.pendaftaran(id uuid primary key,konfigurasi_id uuid references public.konfigurasi_pmb(id),nomor text,nama text,
      kode_prodi text,pengguna_id uuid,paket_biaya_id uuid,telepon text,rincian_biaya jsonb not null default '{}'::jsonb,
      sks_anvullen integer,status text default 'dikirim');
    create table public.paket_biaya_pmb(id uuid primary key,jalur text,kode_prodi text,anvullen_per_sks integer);
    create table public.data_awal_pendaftaran(pendaftaran_id uuid,jalur_masuk text,email text default 'uji@example.edu');
    create table public.tagihan(pendaftaran_id uuid,jenis text,aktif boolean,status text);
    create table public.penerbitan_nim_pmb(pendaftaran_id uuid,status_nim text,diterbitkan_pada timestamptz);
    create function public.hitung_paket_biaya_pmb(p_paket uuid,p_sks integer) returns jsonb language plpgsql as
      $$ begin
        if p_sks not between 0 and 60 then raise exception 'SKS Anvullen di luar batas'; end if;
        return (select jsonb_build_object('anvullen_per_sks',b.anvullen_per_sks,'sks_anvullen',p_sks,
          'tagihan_pertama',case when p_sks=0 then 0 else 100000 end,'menunggu_asesmen',false)
          from public.paket_biaya_pmb b where b.id=p_paket);
      end $$;
    create function public.proses_pendaftaran(p_id uuid,p_status text,p_catatan text) returns void language plpgsql as
      $$ begin update public.pendaftaran set status=p_status where id=p_id;
       if (select (rincian_biaya->>'tagihan_pertama')::bigint>0 from public.pendaftaran where id=p_id) then
         insert into public.tagihan values(p_id,'kuliah_pertama',true,'belum_bayar');
       end if; end $$;
    create table public.riwayat_akses_pengguna(id uuid primary key default gen_random_uuid(),pengguna_id uuid,admin_id uuid,
      peran_lama text,peran_baru text,aktif_lama boolean,aktif_baru boolean,alasan text,waktu timestamptz default now());
    create table public.berkas_pendaftaran(id uuid primary key);
  `);
  if (process.argv.includes('--bundle')) {
    await db.exec(readFileSync('supabase/releases/rpl_workflow_review.sql', 'utf8'));
    if(process.argv.includes('--alur')){
      await db.exec(`alter table public.berkas_pendaftaran add column pendaftaran_id uuid;
        alter table public.berkas_pendaftaran add column jenis text;
        alter table public.berkas_pendaftaran add column nama_asli text;
        alter table public.berkas_pendaftaran add column diunggah_pada timestamptz default now();`);
      await db.exec(readFileSync('supabase/releases/rpl_mfa_kaprodi_opsional_20270101.sql','utf8'));
      await db.exec(readFileSync('supabase/releases/rpl_alur_pengelola_20270101.sql','utf8'));
      const state=await db.query("select status from pmb_private.rpl_pengajuan limit 1");
      assert.equal(state.rows.length,0);
      assert.equal((await db.query("select count(*)::int as n from pg_proc where proname='rpl_teruskan_kaprodi'")).rows[0].n,1);
      const admin='10000000-0000-4000-8000-000000000001',calon='10000000-0000-4000-8000-000000000002';
      const pengelola='10000000-0000-4000-8000-000000000003',kaprodi='10000000-0000-4000-8000-000000000004';
      const pendaftaran='20000000-0000-4000-8000-000000000001',paket='30000000-0000-4000-8000-000000000001';
      await db.exec(`insert into public.pengguna(id,peran) values
       ('${admin}','admin'),('${calon}','calon'),('${pengelola}','pengelola_rpl'),('${kaprodi}','kaprodi');
       insert into public.program_studi(kode,nama) values ('IF','Informatika');
       insert into public.paket_biaya_pmb(id,jalur,kode_prodi) values ('${paket}','rpl','IF');
       insert into public.pendaftaran(id,pengguna_id,kode_prodi,paket_biaya_id,nomor,nama)
        values('${pendaftaran}','${calon}','IF','${paket}','UJI-RPL','Calon Uji');
       insert into public.tagihan values('${pendaftaran}','pendaftaran',true,'lunas');
       insert into public.berkas_pendaftaran(id,pendaftaran_id,jenis,nama_asli)
        values('40000000-0000-4000-8000-000000000001','${pendaftaran}','ijazah_terakhir','ijazah.pdf');
       update pmb_private.rpl_pengaturan set aktif=true;
       select set_config('test.uid','${admin}',false);`);
      const id=(await db.query(`select public.rpl_siapkan_pengajuan('${pendaftaran}') as id`)).rows[0].id;
      assert.equal((await db.query(`select status from pmb_private.rpl_pengajuan where id='${id}'`)).rows[0].status,'validasi_biaya_pendaftaran');
      await db.query(`select public.rpl_validasi_awal('${id}','Berkas terbaca')`);
      assert.equal((await db.query(`select status from pmb_private.rpl_pengajuan where id='${id}'`)).rows[0].status,'menunggu_berkas');
      await db.exec(`update pmb_private.rpl_pengajuan set status='menunggu_pengelola' where id='${id}';
        insert into pmb_private.rpl_akses_prodi(pengguna_id,kode_prodi,aktif) values('${kaprodi}','IF',true);
        select set_config('test.uid','${kaprodi}',false);`);
      assert.equal((await db.query('select count(*)::int as n from public.rpl_daftar_pengajuan()')).rows[0].n,0);
      await db.exec(`select set_config('test.uid','${pengelola}',false);`);
      assert.equal((await db.query('select count(*)::int as n from public.rpl_daftar_pengajuan()')).rows[0].n,1);
      await db.query(`select public.rpl_teruskan_kaprodi('${id}')`);
      await db.exec(`select set_config('test.uid','${kaprodi}',false);`);
      assert.equal((await db.query('select count(*)::int as n from public.rpl_daftar_pengajuan()')).rows[0].n,1);
      console.log('Serah terima Admin → Pengelola → Kaprodi lulus uji skema lokal.');
      await db.exec(readFileSync('supabase/releases/rpl_pengelola_sementara_admin_20270101.sql','utf8'));
      await db.exec(`update pmb_private.rpl_pengajuan set status='menunggu_pengelola' where id='${id}';
        select set_config('test.uid','${calon}',false);`);
      await assert.rejects(db.query(`select public.rpl_teruskan_kaprodi('${id}')`),/Hanya Admin atau Pengelola/);
      await db.exec(`select set_config('test.uid','${admin}',false);
        update pmb_private.rpl_akses_prodi set aktif=false where kode_prodi='IF';`);
      await assert.rejects(db.query(`select public.rpl_teruskan_kaprodi('${id}')`),/Belum ada Kaprodi aktif/);
      await db.exec(`update pmb_private.rpl_akses_prodi set aktif=true where kode_prodi='IF';`);
      await db.query(`select public.rpl_teruskan_kaprodi('${id}')`);
      assert.equal((await db.query(`select status from pmb_private.rpl_pengajuan where id='${id}'`)).rows[0].status,'asesmen');
      await assert.rejects(db.query(`select public.rpl_teruskan_kaprodi('${id}')`),/belum diserahkan Admin/);
      console.log('Admin menjalankan tahap Pengelola: akses calon ditolak, penugasan Kaprodi dan tahap tetap diperiksa.');
      await db.exec(`update pmb_private.rpl_pengajuan set status='validasi_biaya_pendaftaran' where id='${id}';
        insert into public.data_awal_pendaftaran(pendaftaran_id,jalur_masuk) values('${pendaftaran}','rpl');
        select set_config('test.uid','${admin}',false);`);
      await db.exec(readFileSync('supabase/releases/rpl_gerbang_pemeriksaan_pmb_20270101.sql','utf8'));
      await db.exec(readFileSync('supabase/releases/rpl_kunci_baca_sebelum_pemeriksaan_20270101.sql','utf8'));
      await db.exec(readFileSync('supabase/releases/rpl_rekap_admin_20270101.sql','utf8'));
      assert.equal((await db.query('select public.rpl_rekap_admin() as rekap')).rows[0].rekap.length,0);
      assert.equal((await db.query('select count(*)::int as n from public.rpl_daftar_pengajuan()')).rows[0].n,0);
      assert.equal((await db.query(`select public.rpl_detail_pengajuan('${id}') as detail`)).rows[0].detail,null);
      assert.equal((await db.query(`select count(*)::int as n from public.rpl_ringkasan_pengajuan('${id}')`)).rows[0].n,0);
      const belumBayar='20000000-0000-4000-8000-000000000002';
      await db.exec(`insert into public.pendaftaran(id,pengguna_id,kode_prodi,paket_biaya_id,nomor)
        values('${belumBayar}','${calon}','IF','${paket}','UJI-BELUM-BAYAR');
        insert into public.data_awal_pendaftaran(pendaftaran_id,jalur_masuk) values('${belumBayar}','rpl');`);
      await assert.rejects(db.query(`select public.proses_pendaftaran('${belumBayar}','diperiksa','Uji')`),/belum lunas/);
      assert.equal((await db.query(`select status from public.pendaftaran where id='${belumBayar}'`)).rows[0].status,'dikirim');
      const nonRpl='20000000-0000-4000-8000-000000000003',paketNon='30000000-0000-4000-8000-000000000003';
      await db.exec(`insert into public.paket_biaya_pmb(id,jalur,kode_prodi) values('${paketNon}','non_rpl','IF');
        insert into public.pendaftaran(id,pengguna_id,kode_prodi,paket_biaya_id,nomor)
        values('${nonRpl}','${calon}','IF','${paketNon}','UJI-NON-RPL');`);
      await db.query(`select public.proses_pendaftaran('${nonRpl}','diperiksa','Jalur lain')`);
      assert.equal((await db.query(`select count(*)::int as n from pmb_private.rpl_pengajuan where pendaftaran_id='${nonRpl}'`)).rows[0].n,0);
      await db.query(`select public.proses_pendaftaran('${pendaftaran}','diperiksa','Berkas terbaca')`);
      await db.exec(readFileSync('supabase/releases/rpl_jadwal_pengelola.sql','utf8'));
      await db.exec(`update public.pendaftaran set telepon='+6281234567890' where id='${pendaftaran}';
        update pmb_private.rpl_pengajuan set status='menunggu_pengelola' where id='${id}';`);
      await db.exec(`select set_config('test.uid','${pengelola}',false);`);
      const koordinasi=async()=>(await db.query(`select public.rpl_koordinasi_wawancara('${id}') as data`)).rows[0].data;
      assert.equal((await koordinasi()).telepon,'+6281234567890');
      assert.equal((await koordinasi()).wawancara,null);
      const simpan=`select public.rpl_simpan_jadwal_pengelola('${id}',now()+interval '1 day','Ruang RPL','Bawa transkrip')`;
      await db.query(simpan);
      await db.exec(`select set_config('test.uid','${calon}',false);`);
      await assert.rejects(db.query(simpan),/Hanya Admin atau Pengelola/);
      assert.equal((await koordinasi()).telepon,null);
      assert.equal((await koordinasi()).wawancara.lokasi,'Ruang RPL');
      await db.exec(`select set_config('test.uid','${kaprodi}',false);`);
      assert.equal(await koordinasi(),null);
      await db.exec(`select set_config('test.uid','${admin}',false);`);
      await db.query(`select public.rpl_simpan_jadwal_pengelola('${id}',null,null,null)`);
      assert.equal((await koordinasi()).wawancara,null);
      await db.query(simpan);
      await db.query(`select public.rpl_teruskan_kaprodi('${id}')`);
      await assert.rejects(db.query(simpan),/tahap Pengelola RPL/);
      await db.exec(`select set_config('test.uid','${kaprodi}',false);`);
      assert.equal((await koordinasi()).wawancara.lokasi,'Ruang RPL');
      await db.exec(`select set_config('test.uid','${admin}',false);
        update pmb_private.rpl_pengajuan set status='menunggu_berkas' where id='${id}';`);
      console.log('Kontak dan wawancara Pengelola diuji sesuai peran dan tahap.');
      await db.exec(readFileSync('supabase/releases/rpl_skala_nilai_sireka.sql','utf8'));
      const skala=(await db.query('select huruf,bobot::float8,min_nilai::float8 from public.rpl_daftar_skala_lengkap()')).rows;
      assert.deepEqual(skala.map(n=>[n.huruf,n.bobot,n.min_nilai]),[
        ['A',4,80],['A-',3.5,70],['B',3,60],['B-',2.5,50],['C',2,40],['C-',1.5,30],['D',1,20],['E',0,0],
      ]);
      await db.exec('begin');
      await db.query("select public.rpl_simpan_skala_lengkap('B-',2.75,'Cukup baik',55)");
      const sesudahEdit=(await db.query('select huruf,bobot::float8,min_nilai::float8 from public.rpl_daftar_skala_lengkap()')).rows;
      assert.deepEqual(sesudahEdit,skala.map(n=>n.huruf==='B-'?{...n,bobot:2.75,min_nilai:55}:n));
      assert.equal((await db.query("select kategori from public.rpl_daftar_skala_lengkap() where huruf='B-'")).rows[0].kategori,'Cukup baik');
      await db.exec('rollback');
      await assert.rejects(db.query("select public.rpl_simpan_skala_lengkap('A',4,'Sangat baik',110)"),/nilai minimum/);
      await db.exec(`select set_config('test.uid','${calon}',false);`);
      assert.equal((await db.query('select * from public.rpl_daftar_skala_lengkap()')).rows.length,0);
      await assert.rejects(db.query("select public.rpl_simpan_skala_lengkap('A',4,'Sangat baik',80)"),/Hanya admin/);
      await db.exec(`select set_config('test.uid','${admin}',false);`);
      assert.equal((await db.query(`select status from pmb_private.rpl_pengajuan where id='${id}'`)).rows[0].status,'menunggu_berkas');
      assert.equal((await db.query('select count(*)::int as n from public.rpl_daftar_pengajuan()')).rows[0].n,1);
      assert.notEqual((await db.query(`select public.rpl_detail_pengajuan('${id}') as detail`)).rows[0].detail,null);
      const rekapAdmin=(await db.query('select public.rpl_rekap_admin() as rekap')).rows[0].rekap;
      assert.equal(rekapAdmin.length,1);
      assert.equal(rekapAdmin[0].nama_prodi,'Informatika');
      assert.equal(rekapAdmin[0].unggah,0);
      await db.query(`update pmb_private.rpl_pengajuan set kasus_a1='lulusan' where id='${id}'`);
      await db.exec(`insert into pmb_private.rpl_berkas(pengajuan_id,kategori,jenis,versi,nama_asli,lokasi,status,pengunggah_id)
        values('${id}','awal','a1_ijazah',1,'lama.pdf','uji/lama','menunggu','${calon}'),
        ('${id}','awal','a1_ijazah',2,'baru.pdf','uji/baru','sesuai','${calon}');`);
      const rekapVersi=(await db.query('select public.rpl_rekap_admin() as rekap')).rows[0].rekap[0];
      assert.equal(rekapVersi.unggah,1);
      assert.equal(rekapVersi.sesuai,1);
      assert.equal(rekapVersi.menunggu,0);
      assert.equal(rekapVersi.wajib_unggah,1);
      assert.equal(rekapVersi.wajib_sesuai,1);
      await db.query(`update public.pendaftaran set paket_biaya_id='${paketNon}' where id='${pendaftaran}'`);
      assert.equal((await db.query('select count(*)::int as n from public.rpl_daftar_pengajuan()')).rows[0].n,0);
      await db.query(`update public.pendaftaran set paket_biaya_id='${paket}' where id='${pendaftaran}'`);
      await db.exec(`select set_config('test.uid','${calon}',false);`);
      await assert.rejects(db.query('select public.rpl_rekap_admin()'),/Hanya Admin/);
      await db.exec(readFileSync('supabase/releases/rpl_validasi_telepon_20270101.sql','utf8'));
      await assert.rejects(db.query('select public.rpl_simpan_biodata($1,$2)',[id,{telepon_rumah:'0274555123'}]),/format internasional/);
      await assert.rejects(db.query('select public.rpl_simpan_biodata($1,$2)',[id,{telepon_kantor:'+62 274555123'}]),/format internasional/);
      await db.query('select public.rpl_simpan_biodata($1,$2)',[id,{telepon_rumah:'+62274555123',telepon_kantor:'+442079460123'}]);
      assert.equal((await db.query('select telepon_rumah from pmb_private.rpl_pengajuan where id=$1',[id])).rows[0].telepon_rumah,'+62274555123');
      await db.query('select public.rpl_simpan_biodata($1,$2)',[id,{telepon_rumah:'',telepon_kantor:''}]);
      await db.exec(readFileSync('supabase/releases/rpl_koreksi_berkas_20270101.sql','utf8'));
      await db.exec(readFileSync('supabase/releases/rpl_dua_bukti_sanggahan.sql','utf8'));
      await db.exec(`update pmb_private.rpl_pengajuan set status='verifikasi_berkas',kasus_a1='lulusan' where id='${id}';
        select set_config('test.uid','${admin}',false);`);
      const perluKoreksi=(await db.query(`insert into pmb_private.rpl_berkas(pengajuan_id,kategori,jenis,versi,nama_asli,lokasi,pengunggah_id)
        values('${id}','awal','a10',1,'logbook.pdf','uji/logbook','${calon}') returning id`)).rows[0].id;
      await db.query("select public.rpl_periksa_berkas($1,'perbaiki','Halaman belum terbaca')",[perluKoreksi]);
      assert.equal((await db.query('select status from pmb_private.rpl_pengajuan where id=$1',[id])).rows[0].status,'revisi_berkas');
      await db.exec(`select set_config('test.uid','${calon}',false)`);
      await assert.rejects(db.query("select public.rpl_lanjut_tahap($1,'kirim_berkas',null)",[id]),/belum diganti/);
      const lokasiKoreksi=`${calon}/rpl/${id}/50000000-0000-4000-8000-000000000001.pdf`;
      await db.query("insert into storage.objects(bucket_id,name) values('berkas-pmb',$1)",[lokasiKoreksi]);
      await assert.rejects(db.query("select public.rpl_catat_berkas($1,'a1_ijazah','awal',$2,'baru.pdf')",[id,lokasiKoreksi]),/sudah sesuai/);
      await db.query("select public.rpl_catat_berkas($1,'a10','awal',$2,'logbook-perbaikan.pdf')",[id,lokasiKoreksi]);
      assert.equal((await db.query("select max(versi) as versi from pmb_private.rpl_berkas where pengajuan_id=$1 and jenis='a10'",[id])).rows[0].versi,2);
      await db.query("select public.rpl_lanjut_tahap($1,'kirim_berkas',null)",[id]);
      assert.equal((await db.query('select status from pmb_private.rpl_pengajuan where id=$1',[id])).rows[0].status,'verifikasi_berkas');
      console.log('Koreksi: Admin kembalikan → calon ganti versi → kirim ulang lulus.');
      assert.equal((await db.query('select count(*)::int as n from public.rpl_daftar_pengajuan()')).rows[0].n,1);
      console.log('Gerbang PMB → RPL lulus uji skema lokal.');
      await db.exec(readFileSync('supabase/releases/rpl_serah_hasil_pengelola.sql','utf8'));
      await db.exec(readFileSync('supabase/releases/rpl_status_transkrip.sql','utf8'));
      const kurHasil=(await db.query("insert into pmb_private.rpl_kurikulum(kode_prodi,nama_versi,sks_dasar,status,terbit_pada) values('IF','Uji serah hasil',3,'terbit',now()) returning id")).rows[0].id;
      const mkHasil=(await db.query("insert into pmb_private.rpl_mata_kuliah(kurikulum_id,kode,nama,sks) values($1,'IF901','Basis Data',3) returning id",[kurHasil])).rows[0].id;
      await db.query("insert into pmb_private.rpl_mata_kuliah(kurikulum_id,kode,nama,sks) values($1,'IF902','Algoritma',1)",[kurHasil]);
      const konfigurasi=(await db.query("insert into public.konfigurasi_pmb(id,tahun_akademik_mulai,semester_masuk) values(gen_random_uuid(),2027,'ganjil') returning id")).rows[0].id;
      await db.query("update public.pendaftaran set konfigurasi_id=$1,rincian_biaya='{\"anvullen_per_sks\":25000}' where id=$2",[konfigurasi,pendaftaran]);
      await db.query("update pmb_private.rpl_pengajuan set kurikulum_id=$1,status='asesmen' where id=$2",[kurHasil,id]);
      await db.exec(`select set_config('test.uid','${kaprodi}',false);`);
      const hasilId=(await db.query('select public.rpl_buat_draf_asesmen($1) as hasil',[id])).rows[0].hasil.id;
      await db.query("select public.rpl_simpan_penilaian_mk($1,$2,'transfer','Basis Data',3,'A',null)",[hasilId,mkHasil]);
      await db.exec(readFileSync('supabase/releases/rpl_lengkapi_penilaian_kaprodi.sql','utf8'));
      await db.query("update pmb_private.rpl_pengajuan set institusi_asal='Kampus Uji' where id=$1",[id]);
      assert.deepEqual((await db.query('select * from public.rpl_asal_kampus_kaprodi()')).rows,[{id,institusi_asal:'Kampus Uji'}]);
      await assert.rejects(db.query("select public.rpl_terbitkan_hasil($1,'Asesmen selesai')",[hasilId]),/belum lengkap/);
      await db.query("update pmb_private.rpl_akses_prodi set aktif=false where pengguna_id=$1",[kaprodi]);
      assert.equal((await db.query('select * from public.rpl_asal_kampus_kaprodi()')).rows.length,0);
      await assert.rejects(db.query('select public.rpl_tandai_sisa_tidak_diakui($1)',[hasilId]),/tidak tersedia untuk akun ini/);
      await db.query("update pmb_private.rpl_akses_prodi set aktif=true where pengguna_id=$1",[kaprodi]);
      assert.equal((await db.query('select public.rpl_tandai_sisa_tidak_diakui($1) as jumlah',[hasilId])).rows[0].jumlah,1);
      assert.equal((await db.query('select public.rpl_tandai_sisa_tidak_diakui($1) as jumlah',[hasilId])).rows[0].jumlah,0);
      assert.equal((await db.query('select sks_diakui from pmb_private.rpl_asesmen_mk where asesmen_id=$1 and mata_kuliah_id=$2',[hasilId,mkHasil])).rows[0].sks_diakui,3);
      await db.query("select public.rpl_terbitkan_hasil($1,'Asesmen selesai')",[hasilId]);
      await db.exec(`select set_config('test.uid','${admin}',false);`);
      await assert.rejects(db.query('select public.rpl_sampaikan_hasil($1)',[hasilId]),/belum siap/);
      await db.exec(`select set_config('test.uid','${calon}',false);`);
      assert.equal((await db.query('select public.rpl_data_transkrip($1) as data',[hasilId])).rows[0].data,null);
      await assert.rejects(db.query('select public.rpl_serahkan_hasil_admisi($1)',[hasilId]),/Hanya Admin atau Pengelola/);
      await db.exec(`select set_config('test.uid','${pengelola}',false);`);
      const daftarHasil=(await db.query('select status,asesmen_id_hasil from public.rpl_daftar_pengajuan()')).rows;
      assert.deepEqual(daftarHasil,[{status:'hasil_kaprodi',asesmen_id_hasil:hasilId}]);
      assert.equal((await db.query('select public.rpl_data_transkrip($1) as data',[hasilId])).rows[0].data.statusHasil,'selesai');
      await db.query('select public.rpl_serahkan_hasil_admisi($1)',[hasilId]);
      assert.equal((await db.query('select count(*)::int as n from public.rpl_daftar_pengajuan()')).rows[0].n,0);
      await db.exec(`select set_config('test.uid','${admin}',false);`);
      await assert.rejects(db.query('select public.rpl_serahkan_hasil_admisi($1)',[hasilId]),/antrean hasil/);
      await db.query('select public.rpl_sampaikan_hasil($1)',[hasilId]);
      assert.equal((await db.query('select status from pmb_private.rpl_pengajuan where id=$1',[id])).rows[0].status,'menunggu_tanggapan');
      await db.exec(`select set_config('test.uid','${calon}',false);`);
      assert.equal((await db.query('select public.rpl_data_transkrip($1) as data',[hasilId])).rows[0].data.statusHasil,'disampaikan');
      await db.query("select public.rpl_tanggapi_hasil($1,$2,'peninjauan','Mohon periksa bukti tambahan')",[id,hasilId]);
      for (const jenis of ['bukti_tambahan','bukti_tambahan_2','bukti_tambahan']) {
        const lokasi=calon+'/rpl/'+id+'/'+crypto.randomUUID()+'.pdf';
        await db.query("insert into storage.objects(bucket_id,name) values('berkas-pmb',$1)",[lokasi]);
        await db.query("select public.rpl_catat_berkas($1,$2,'susulan',$3,'bukti.pdf')",[id,jenis,lokasi]);
      }
      await db.exec(readFileSync('supabase/releases/rpl_salin_baris_revisi.sql','utf8'));
      const bukti=await db.query("select jenis,max(versi) as versi from pmb_private.rpl_berkas where asesmen_id=$1 and kategori='susulan' group by jenis order by jenis",[hasilId]);
      assert.deepEqual(bukti.rows.map(b=>b.versi),[2,1]);
      await db.query("update pmb_private.rpl_pengajuan set status='asesmen' where id=$1",[id]);
      await db.query("select set_config('test.uid',asesor_id::text,false) from pmb_private.rpl_asesmen where id=$1",[hasilId]);
      const revisi=(await db.query('select public.rpl_buat_draf_asesmen($1) as d',[id])).rows[0].d;
      const jumlahBaris=async a=>(await db.query('select count(*)::int as n from pmb_private.rpl_asesmen_mk where asesmen_id=$1',[a])).rows[0].n;
      assert.ok(await jumlahBaris(hasilId)>0);
      assert.equal(await jumlahBaris(revisi.id),await jumlahBaris(hasilId));
      console.log('Hasil Kaprodi → Pengelola RPL → Admisi → calon lulus uji lokal.');
    }
    const rows = await db.query("select count(*)::int as n from pg_tables where schemaname='pmb_private' and tablename like 'rpl_%'");
    assert.equal(rows.rows[0].n, process.argv.includes('--alur') ? 17 : 16);
    assert.equal((await db.query('select aktif from pmb_private.rpl_pengaturan')).rows[0].aktif, process.argv.includes('--alur'));
    assert.equal((await db.query("select count(*)::int as n from pmb_private.rpl_jenis_dokumen_asesmen")).rows[0].n, process.argv.includes('--alur') ? 20 : 19);
    console.log('Paket SQL RPL satu transaksi lulus uji lokal.');
  } else {
  await db.exec(readFileSync('supabase/drafts/rpl_pmb_anvullen_400.sql', 'utf8'));
  await db.exec(readFileSync('supabase/drafts/rpl_fondasi_tertutup.sql', 'utf8'));
  const tables = await db.query("select count(*)::int as jumlah from pg_tables where schemaname='pmb_private' and tablename like 'rpl_%'");
  assert.equal(tables.rows[0].jumlah, 15);
  const access = await db.query("select relrowsecurity, has_table_privilege('authenticated', 'pmb_private.rpl_pengajuan', 'select') as boleh_baca from pg_class where oid='pmb_private.rpl_pengajuan'::regclass");
  assert.equal(access.rows[0].relrowsecurity, true);
  assert.equal(access.rows[0].boleh_baca, false);
  const setting = await db.query('select aktif from pmb_private.rpl_pengaturan');
  assert.equal(setting.rows[0].aktif, false);
  await db.exec(readFileSync('supabase/drafts/rpl_akses_baca.sql', 'utf8'));
  const calon = '11111111-1111-4111-8111-111111111111';
  const lain = '22222222-2222-4222-8222-222222222222';
  const kaprodi = '33333333-3333-4333-8333-333333333333';
  const admisi = '66666666-6666-4666-8666-666666666666';
  await db.query('insert into public.pengguna(id,peran) values ($1,$2),($3,$4),($5,$6),($7,$8)', [calon,'calon',lain,'calon',kaprodi,'kaprodi',admisi,'admin']);
  await db.exec("insert into public.program_studi(kode,nama) values ('IF','Informatika'),('TK','Teknik Komputer')");
  const pengajuan = (await db.query("insert into pmb_private.rpl_pengajuan(pengguna_id,kode_prodi) values ($1,'IF') returning id", [calon])).rows[0].id;
  await db.exec('update pmb_private.rpl_pengaturan set aktif=true');
  await db.exec(`set test.uid='${calon}'`);
  assert.equal((await db.query('select count(*)::int as n from public.rpl_ringkasan_pengajuan($1)', [pengajuan])).rows[0].n, 1);
  assert.equal((await db.query('select count(*)::int as n from public.rpl_daftar_pengajuan()')).rows[0].n, 1);
  await db.exec('update pmb_private.rpl_pengaturan set aktif=false');
  assert.equal((await db.query('select count(*)::int as n from public.rpl_ringkasan_pengajuan($1)', [pengajuan])).rows[0].n, 0);
  await db.exec('update pmb_private.rpl_pengaturan set aktif=true');
  await db.exec(`set test.uid='${lain}'`);
  assert.equal((await db.query('select count(*)::int as n from public.rpl_ringkasan_pengajuan($1)', [pengajuan])).rows[0].n, 0);
  assert.equal((await db.query('select count(*)::int as n from public.rpl_daftar_pengajuan()')).rows[0].n, 0);
  await db.query("insert into pmb_private.rpl_akses_prodi(pengguna_id,kode_prodi) values ($1,'TK')", [kaprodi]);
  await db.exec(`set test.uid='${kaprodi}'; set test.jwt='{"aal":"aal2"}'`);
  assert.equal((await db.query('select count(*)::int as n from public.rpl_ringkasan_pengajuan($1)', [pengajuan])).rows[0].n, 0);
  await db.query("insert into pmb_private.rpl_akses_prodi(pengguna_id,kode_prodi) values ($1,'IF')", [kaprodi]);
  await db.exec('set test.jwt=\'{"aal":"aal1"}\'');
  assert.equal((await db.query('select count(*)::int as n from public.rpl_ringkasan_pengajuan($1)', [pengajuan])).rows[0].n, 0);
  await db.exec('set test.jwt=\'{"aal":"aal2"}\'');
  assert.equal((await db.query('select count(*)::int as n from public.rpl_ringkasan_pengajuan($1)', [pengajuan])).rows[0].n, 1);
  await db.query('update public.pengguna set aktif=false where id=$1', [kaprodi]);
  assert.equal((await db.query('select count(*)::int as n from public.rpl_ringkasan_pengajuan($1)', [pengajuan])).rows[0].n, 0);
  await db.exec(readFileSync('supabase/drafts/rpl_tanggapan_hasil.sql', 'utf8'));
  const kurikulum = (await db.query("insert into pmb_private.rpl_kurikulum(kode_prodi,nama_versi,sks_dasar) values ('IF','Uji 2027',144) returning id")).rows[0].id;
  await db.query("update pmb_private.rpl_pengajuan set kurikulum_id=$1,status='menunggu_tanggapan' where id=$2", [kurikulum,pengajuan]);
  const asesmen = [];
  for (const versi of [1,2]) {
    const row = await db.query(`insert into pmb_private.rpl_asesmen
      (pengajuan_id,kurikulum_id,versi,asesor_id,status,komentar,sks_dasar,
       tarif_per_sks,lokasi_transkrip,selesai_pada,disampaikan_pada)
      values ($1,$2,$3,$4,'disampaikan','Hasil uji',144,50000,'uji.pdf',now(),now()) returning id`,
    [pengajuan,kurikulum,versi,kaprodi]);
    asesmen.push(row.rows[0].id);
  }
  await db.exec(`set test.uid='${lain}'`);
  await assert.rejects(db.query("select public.rpl_tanggapi_hasil($1,$2,'setuju',null)", [pengajuan,asesmen[1]]), /tidak tersedia/);
  await db.exec(`set test.uid='${calon}'`);
  await assert.rejects(db.query("select public.rpl_tanggapi_hasil($1,$2,'setuju',null)", [pengajuan,asesmen[0]]), /bukan versi aktif/);
  await assert.rejects(db.query("select public.rpl_tanggapi_hasil($1,$2,'peninjauan',' ')", [pengajuan,asesmen[1]]), /Alasan peninjauan/);
  assert.equal((await db.query("select public.rpl_tanggapi_hasil($1,$2,'setuju',null) as status", [pengajuan,asesmen[1]])).rows[0].status, 'disetujui');
  await assert.rejects(db.query("select public.rpl_tanggapi_hasil($1,$2,'setuju',null)", [pengajuan,asesmen[1]]), /tidak tersedia/);
  assert.equal((await db.query("select count(*)::int as n from pmb_private.rpl_riwayat where pengajuan_id=$1 and tindakan='tanggapan_hasil'", [pengajuan])).rows[0].n, 1);
  const pengajuanUlang = (await db.query("insert into pmb_private.rpl_pengajuan(pengguna_id,kode_prodi,kurikulum_id,status) values ($1,'IF',$2,'menunggu_tanggapan') returning id", [lain,kurikulum])).rows[0].id;
  const hasilUlang = (await db.query(`insert into pmb_private.rpl_asesmen
    (pengajuan_id,kurikulum_id,versi,asesor_id,status,komentar,sks_dasar,
     tarif_per_sks,lokasi_transkrip,selesai_pada,disampaikan_pada)
    values ($1,$2,1,$3,'disampaikan','Hasil uji',144,50000,'uji-ulang.pdf',now(),now()) returning id`,
  [pengajuanUlang,kurikulum,kaprodi])).rows[0].id;
  await db.exec(`set test.uid='${lain}'`);
  assert.equal((await db.query("select public.rpl_tanggapi_hasil($1,$2,'peninjauan','Bukti tambahan') as status", [pengajuanUlang,hasilUlang])).rows[0].status, 'peninjauan');
  assert.equal((await db.query('select status from pmb_private.rpl_asesmen where id=$1', [hasilUlang])).rows[0].status, 'ditinjau_ulang');
  assert.equal((await db.query('select alasan from pmb_private.rpl_tanggapan_hasil where asesmen_id=$1', [hasilUlang])).rows[0].alasan, 'Bukti tambahan');
  await db.exec(readFileSync('supabase/drafts/rpl_draf_asesmen.sql', 'utf8'));
  await db.query("update pmb_private.rpl_pengajuan set status='asesmen' where id=$1", [pengajuanUlang]);
  await db.query('update public.pengguna set aktif=true where id=$1', [kaprodi]);
  await db.query("update pmb_private.rpl_akses_prodi set aktif=false where pengguna_id=$1 and kode_prodi='IF'", [kaprodi]);
  await db.exec(`set test.uid='${kaprodi}'; set test.jwt='{"aal":"aal2"}'`);
  await assert.rejects(db.query('select public.rpl_buat_draf_asesmen($1)', [pengajuanUlang]), /tidak ditugaskan/);
  await db.query("update pmb_private.rpl_akses_prodi set aktif=true where pengguna_id=$1 and kode_prodi='IF'", [kaprodi]);
  await db.exec('set test.jwt=\'{"aal":"aal1"}\'');
  await assert.rejects(db.query('select public.rpl_buat_draf_asesmen($1)', [pengajuanUlang]), /MFA diperlukan/);
  await db.exec('set test.jwt=\'{"aal":"aal2"}\'');
  const drafBaru = (await db.query('select public.rpl_buat_draf_asesmen($1) as hasil', [pengajuanUlang])).rows[0].hasil;
  assert.equal(drafBaru.versi, 2);
  assert.equal((await db.query('select sebelumnya_id from pmb_private.rpl_asesmen where id=$1', [drafBaru.id])).rows[0].sebelumnya_id, hasilUlang);
  assert.equal((await db.query('select status from pmb_private.rpl_asesmen where id=$1', [hasilUlang])).rows[0].status, 'ditinjau_ulang');
  await assert.rejects(db.query('select public.rpl_buat_draf_asesmen($1)', [pengajuanUlang]), /Draf asesmen sudah ada/);
  await db.exec(readFileSync('supabase/drafts/rpl_penilaian_mk.sql', 'utf8'));
  await db.exec("insert into pmb_private.rpl_skala_nilai(huruf,bobot) values ('A',4.00)");
  const mk1 = (await db.query("insert into pmb_private.rpl_mata_kuliah(kurikulum_id,kode,nama,sks) values ($1,'IF101','Basis Data',3) returning id", [kurikulum])).rows[0].id;
  const mk2 = (await db.query("insert into pmb_private.rpl_mata_kuliah(kurikulum_id,kode,nama,sks) values ($1,'IF102','Algoritma',2) returning id", [kurikulum])).rows[0].id;
  await db.exec(readFileSync('supabase/releases/rpl_status_simpan_baris_asesmen.sql','utf8'));
  await db.exec(readFileSync('supabase/releases/rpl_ringkasan_draf_asesmen.sql','utf8'));
  const bacaBaris=async()=>(await db.query('select public.rpl_draf_asesmen($1) as data',
    [pengajuanUlang])).rows[0].data.mataKuliah;
  assert.deepEqual((await bacaBaris()).map(m=>m.tersimpan), [false,false]);
  assert.deepEqual((await db.query('select public.rpl_draf_asesmen($1) as data',[pengajuanUlang])).rows[0].data.skalaNilai,['A']);
  await db.exec(`set test.uid='${lain}'`);
  assert.equal((await db.query('select public.rpl_draf_asesmen($1) as data', [pengajuanUlang])).rows[0].data, null);
  await db.exec(`set test.uid='${kaprodi}'`);
  await assert.rejects(db.query("select public.rpl_simpan_penilaian_mk($1,$2,'transfer','',3,'A','')", [drafBaru.id,mk1]), /Bukti dan nilai wajib/);
  await db.query("select public.rpl_simpan_penilaian_mk($1,$2,'transfer','Transkrip D3',3,'A','Sesuai')", [drafBaru.id,mk1]);
  assert.equal((await bacaBaris()).find(m=>m.id===mk1).tersimpan,true);
  const simpanBobot=await db.query("select public.rpl_simpan_penilaian_dan_bobot($1,$2,'transfer','Transkrip D3 diperiksa',3,'A','Koreksi') as hasil", [drafBaru.id,mk1]);
  assert.equal(simpanBobot.rows[0].hasil.bobot,4);
  assert.equal((await bacaBaris()).find(m=>m.id===mk1).bobot,4);
  assert.equal((await bacaBaris()).find(m=>m.id===mk1).bukti,'Transkrip D3 diperiksa');
  await assert.rejects(db.query("select public.rpl_terbitkan_hasil($1,'Hasil asesmen')", [drafBaru.id]), /belum lengkap/);
  await db.query('select public.rpl_simpan_penilaian_mk($1,$2,null,null,null,null,$3)', [drafBaru.id,mk2,'Tidak diakui']);
  assert.equal((await bacaBaris()).find(m=>m.id===mk2).tersimpan,true);
  const terbit = (await db.query("select public.rpl_terbitkan_hasil($1,'Hasil asesmen') as hasil", [drafBaru.id])).rows[0].hasil;
  assert.equal(terbit.sks_diakui, 3);
  assert.equal(terbit.sisa_sks, 141);
  assert.equal((await db.query('select status from pmb_private.rpl_pengajuan where id=$1', [pengajuanUlang])).rows[0].status, 'hasil_kaprodi');
  assert.equal((await db.query('select lokasi_transkrip from pmb_private.rpl_asesmen where id=$1', [drafBaru.id])).rows[0].lokasi_transkrip, `rpl://asesmen/${drafBaru.id}`);
  await assert.rejects(db.query('select public.rpl_terbitkan_hasil($1,$2)', [drafBaru.id,'Ulang']), /Draf asesmen tidak tersedia/);
  await db.exec(readFileSync('supabase/drafts/rpl_data_transkrip.sql', 'utf8'));
  const konfigurasi = '44444444-4444-4444-8444-444444444444';
  const pendaftaran = '55555555-5555-4555-8555-555555555555';
  await db.query("insert into public.konfigurasi_pmb(id,tahun_akademik_mulai,semester_masuk) values ($1,2027,'ganjil')", [konfigurasi]);
  await db.query("insert into public.pendaftaran(id,konfigurasi_id,nomor,nama,kode_prodi,paket_biaya_id,rincian_biaya) values ($1,$2,'UJI-RPL-01','Mahasiswa Uji','IF',$3,$4)", [pendaftaran,konfigurasi,'77777777-7777-4777-8777-777777777777',{anvullen_per_sks:50000}]);
  await db.query('update pmb_private.rpl_pengajuan set pendaftaran_id=$1 where id=$2', [pendaftaran,pengajuanUlang]);
  await db.exec(`set test.uid='${lain}'`);
  assert.equal((await db.query('select public.rpl_data_transkrip($1) as data', [drafBaru.id])).rows[0].data, null);
  await db.exec(readFileSync('supabase/drafts/rpl_penyampaian_hasil.sql', 'utf8'));
  await db.exec(`set test.uid='${admisi}'`);
  assert.equal((await db.query('select public.rpl_sampaikan_hasil($1) as hasil', [drafBaru.id])).rows[0].hasil.tarif_per_sks, 50000);
  await db.exec(`set test.uid='${lain}'`);
  const sumberPdf = (await db.query('select public.rpl_data_transkrip($1) as data', [drafBaru.id])).rows[0].data;
  assert.equal(sumberPdf.nomorPendaftaran, 'UJI-RPL-01');
  assert.equal(sumberPdf.mataKuliah.length, 2);
  await db.exec(`set test.uid='${calon}'`);
  assert.equal((await db.query('select public.rpl_data_transkrip($1) as data', [drafBaru.id])).rows[0].data, null);
  await db.exec(readFileSync('supabase/drafts/rpl_akun_kaprodi.sql', 'utf8'));
  const petugasBaru = '88888888-8888-4888-8888-888888888888';
  await db.query("insert into public.pengguna(id,peran) values ($1,'operator')", [petugasBaru]);
  await assert.rejects(db.query("select public.rpl_tetapkan_kaprodi($1,'IF','Penugasan prodi')", [petugasBaru]), /Hanya admin/);
  await db.exec(`set test.uid='${admisi}'`);
  await db.query("select public.rpl_tetapkan_kaprodi($1,'IF','Penugasan prodi')", [petugasBaru]);
  assert.equal((await db.query('select peran from public.pengguna where id=$1', [petugasBaru])).rows[0].peran, 'kaprodi');
  assert.equal((await db.query('select count(*)::int as n from public.rpl_daftar_akses_kaprodi($1)', [petugasBaru])).rows[0].n, 1);
  assert.equal((await db.query("select aktif from pmb_private.rpl_akses_prodi where pengguna_id=$1 and kode_prodi='IF'", [petugasBaru])).rows[0].aktif, true);
  await db.query("select public.rpl_cabut_akses_kaprodi($1,'IF','Masa tugas selesai')", [petugasBaru]);
  assert.equal((await db.query("select aktif from pmb_private.rpl_akses_prodi where pengguna_id=$1 and kode_prodi='IF'", [petugasBaru])).rows[0].aktif, false);
  assert.equal((await db.query('select count(*)::int as n from public.riwayat_akses_pengguna where pengguna_id=$1', [petugasBaru])).rows[0].n, 2);
  await db.exec(readFileSync('supabase/drafts/rpl_pengajuan_calon.sql', 'utf8'));
  await db.exec(readFileSync('supabase/drafts/rpl_aturan_dokumen.sql', 'utf8'));
  await db.exec(readFileSync('supabase/drafts/rpl_berkas_dan_tahap.sql', 'utf8'));
  await db.exec(readFileSync('supabase/drafts/rpl_registrasi_dan_katalog.sql', 'utf8'));
  const paket = '77777777-7777-4777-8777-777777777777';
  await db.query("insert into public.paket_biaya_pmb values($1,'rpl','IF',50000)", [paket]);
  assert.equal((await db.query("select public.hitung_paket_biaya_pmb($1,141) as biaya", [paket])).rows[0].biaya.sks_anvullen,141);
  await assert.rejects(db.query('select public.hitung_paket_biaya_pmb($1,401)', [paket]), /di luar batas/);
  await db.query("insert into public.data_awal_pendaftaran(pendaftaran_id,jalur_masuk) values($1,'rpl')", [pendaftaran]);
  await db.query('update public.pendaftaran set pengguna_id=$1 where id=$2', [lain,pendaftaran]);
  const baru = '99999999-9999-4999-8999-999999999999';
  await db.query("insert into public.pendaftaran(id,konfigurasi_id,nomor,nama,kode_prodi,pengguna_id,paket_biaya_id) values($1,$2,'UJI-RPL-02','Calon Baru','IF',$3,$4)", [baru,konfigurasi,calon,paket]);
  await db.query("insert into public.data_awal_pendaftaran(pendaftaran_id,jalur_masuk) values($1,'rpl')", [baru]);
  await db.exec(`set test.uid='${calon}'`);
  const pengajuanBaru = (await db.query('select public.rpl_mulai_pengajuan($1) as id', [baru])).rows[0].id;
  assert.equal((await db.query('select public.rpl_mulai_pengajuan($1) as id', [baru])).rows[0].id, pengajuanBaru);
  await assert.rejects(db.query('select public.rpl_mulai_pengajuan($1)', [pendaftaran]), /tidak tersedia/);
  await db.query('select public.rpl_simpan_biodata($1,$2)', [pengajuanBaru,{kasus_a1:'lulusan',status_perkawinan:'belum_kawin',kebangsaan:'WNI',pendidikan_terakhir:'D3',institusi_asal:'Kampus Asal',dasar_rekognisi:'transfer'}]);
  await db.query('select public.rpl_kirim_pengajuan($1)', [pengajuanBaru]);
  await db.exec(`set test.uid='${admisi}'`);
  await assert.rejects(db.query("select public.rpl_lanjut_tahap($1,'validasi_biaya',null)", [pengajuanBaru]), /belum lunas/);
  await db.query("insert into public.tagihan values($1,'pendaftaran',true,'lunas')", [baru]);
  await db.query("select public.rpl_lanjut_tahap($1,'validasi_biaya',null)", [pengajuanBaru]);
  await db.exec(`set test.uid='${calon}'`);
  await assert.rejects(db.query("select public.rpl_lanjut_tahap($1,'kirim_berkas',null)", [pengajuanBaru]), /A1/);
  const lokasi = `${calon}/rpl/${pengajuanBaru}/11111111-1111-4111-8111-111111111111.pdf`;
  await db.query("insert into storage.objects(bucket_id,name) values('berkas-pmb',$1)", [lokasi]);
  const berkasA1 = (await db.query("select public.rpl_catat_berkas($1,'a1_ijazah','awal',$2,'Ijazah.pdf') as id", [pengajuanBaru,lokasi])).rows[0].id;
  await assert.rejects(db.query("select public.rpl_lanjut_tahap($1,'kirim_berkas',null)", [pengajuanBaru]), /A2/);
  const lokasiA2 = `${calon}/rpl/${pengajuanBaru}/22222222-2222-4222-8222-222222222222.pdf`;
  await db.query("insert into storage.objects(bucket_id,name) values('berkas-pmb',$1)", [lokasiA2]);
  const berkasA2 = (await db.query("select public.rpl_catat_berkas($1,'a2','awal',$2,'Transkrip.pdf') as id", [pengajuanBaru,lokasiA2])).rows[0].id;
  await db.query("select public.rpl_lanjut_tahap($1,'kirim_berkas',null)", [pengajuanBaru]);
  await db.exec(`set test.uid='${admisi}'`);
  await db.query("select public.rpl_periksa_berkas($1,'sesuai',null)", [berkasA1]);
  await db.query("select public.rpl_periksa_berkas($1,'sesuai',null)", [berkasA2]);
  await db.query("update pmb_private.rpl_kurikulum set status='terbit',terbit_pada=now() where id=$1", [kurikulum]);
  await db.query('select public.rpl_tetapkan_kurikulum($1,$2)', [pengajuanBaru,kurikulum]);
  await db.query("select public.rpl_lanjut_tahap($1,'teruskan_asesmen',null)", [pengajuanBaru]);
  assert.equal((await db.query('select status from pmb_private.rpl_pengajuan where id=$1', [pengajuanBaru])).rows[0].status,'asesmen');
  await db.query("select public.rpl_atur_syarat_berkas('a3',true,true)");
  assert.equal((await db.query("select wajib from pmb_private.rpl_jenis_dokumen_asesmen where kode='a3'")).rows[0].wajib,true);
  await assert.rejects(db.query('select public.rpl_terbitkan_tagihan($1)', [pengajuanBaru]), /Persetujuan/);
  await db.query("insert into public.tagihan values($1,'pendaftaran',true,'lunas')", [pendaftaran]);
  await db.exec(`set test.uid='${lain}'`);
  await db.query("select public.rpl_tanggapi_hasil($1,$2,'setuju',null)", [pengajuanUlang,drafBaru.id]);
  await db.exec(`set test.uid='${admisi}'`);
  const tagihanRpl = (await db.query('select public.rpl_terbitkan_tagihan($1) as hasil', [pengajuanUlang])).rows[0].hasil;
  assert.equal(tagihanRpl.sisaSks,141);
  assert.equal((await db.query('select sks_anvullen from public.pendaftaran where id=$1', [pendaftaran])).rows[0].sks_anvullen,141);
  await assert.rejects(db.query('select public.rpl_sinkron_registrasi($1)', [pengajuanUlang]), /belum lunas/);
  await db.query("update public.tagihan set status='lunas' where pendaftaran_id=$1 and jenis='kuliah_pertama'", [pendaftaran]);
  assert.equal((await db.query('select public.rpl_sinkron_registrasi($1) as status', [pengajuanUlang])).rows[0].status,'lunas');
  await db.query("insert into public.penerbitan_nim_pmb values($1,'berlaku',now())", [pendaftaran]);
  assert.equal((await db.query('select public.rpl_sinkron_registrasi($1) as status', [pengajuanUlang])).rows[0].status,'nim_terbit');
  await db.exec(`set test.uid='${calon}'`);
  await assert.rejects(db.query("select public.rpl_buat_kurikulum('IF','Uji',10,'Surat resmi')"), /Hanya admin/);
  await db.exec(`set test.uid='${admisi}'`);
  await db.query("select public.rpl_buat_kurikulum('IF','Versi Baru',3,'SK Prodi') as id");
  const kurBaru = (await db.query("select id from pmb_private.rpl_kurikulum where nama_versi='Versi Baru'")).rows[0].id;
  await db.query("select public.rpl_simpan_mata_kuliah($1,'IF301','Basis Data Lanjut',3,3,'wajib')", [kurBaru]);
  await db.exec(readFileSync('supabase/releases/rpl_katalog_sks_pilihan.sql', 'utf8'));
  await db.query("select public.rpl_simpan_mata_kuliah($1,'IF302','Pilihan Informatika',2,3,'pilihan')", [kurBaru]);
  await db.query("update pmb_private.rpl_kurikulum set sks_dasar=6 where id=$1", [kurBaru]);
  await assert.rejects(db.query('select public.rpl_terbitkan_kurikulum($1)', [kurBaru]), /total SKS katalog/);
  await db.query("update pmb_private.rpl_kurikulum set sks_dasar=2 where id=$1", [kurBaru]);
  await assert.rejects(db.query('select public.rpl_terbitkan_kurikulum($1)', [kurBaru]), /seluruh SKS wajib/);
  await db.query("update pmb_private.rpl_kurikulum set sks_dasar=4 where id=$1", [kurBaru]);
  await db.query('select public.rpl_terbitkan_kurikulum($1)', [kurBaru]);
  assert.equal((await db.query("select status from pmb_private.rpl_kurikulum where id=$1", [kurikulum])).rows[0].status,'arsip');
  await db.query("update pmb_private.rpl_pengajuan set status='disetujui' where id=$1", [pengajuanBaru]);
  const hasilNol = (await db.query(`insert into pmb_private.rpl_asesmen
    (pengajuan_id,kurikulum_id,versi,asesor_id,status,komentar,sks_dasar,sks_diakui,
     tarif_per_sks,lokasi_transkrip,selesai_pada,disampaikan_pada)
    values($1,$2,1,$3,'disetujui','Hasil penuh',144,144,50000,'rpl://uji',now(),now()) returning id`,
  [pengajuanBaru,kurikulum,kaprodi])).rows[0].id;
  await db.query("insert into pmb_private.rpl_tanggapan_hasil(pengajuan_id,asesmen_id,pengguna_id,keputusan) values($1,$2,$3,'setuju')",
    [pengajuanBaru,hasilNol,calon]);
  assert.equal((await db.query('select public.rpl_terbitkan_tagihan($1) as hasil', [pengajuanBaru])).rows[0].hasil.sisaSks,0);
  assert.equal((await db.query("select count(*)::int as n from public.tagihan where pendaftaran_id=$1 and jenis='kuliah_pertama'", [baru])).rows[0].n,0);
  assert.equal((await db.query('select public.rpl_sinkron_registrasi($1) as status', [pengajuanBaru])).rows[0].status,'lunas');
  await db.exec(readFileSync('supabase/drafts/rpl_email.sql', 'utf8'));
  await db.query("update pmb_private.rpl_pengajuan set status='menunggu_tanggapan' where id=$1", [pengajuanBaru]);
  await db.query("insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan) values($1,$2,'sampaikan_hasil')", [pengajuanBaru,admisi]);
  const emailRpl = (await db.query('select public.rpl_ambil_email(null) as tugas')).rows[0].tugas;
  assert.equal(emailRpl.jenis,'hasil_asesmen');
  assert.equal(emailRpl.email,'uji@example.edu');
  assert.equal((await db.query('select public.rpl_selesaikan_email($1,$2,$3) as ok', [emailRpl.id,emailRpl.kunci,'terkirim'])).rows[0].ok,true);
  console.log('Skema RPL tertutup lulus uji dasar.');
  }
} finally {
  await db.close();
}
