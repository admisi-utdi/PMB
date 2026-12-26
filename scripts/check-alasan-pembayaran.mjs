import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const petugas='11111111-1111-4111-8111-111111111111';
const tagihan='22222222-2222-4222-8222-222222222222';
try{
 await db.exec(`
  create role authenticated;create role anon;create schema auth;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
  create table public.pengguna(id uuid primary key,peran text,aktif boolean);
  create function public.petugas_pmb() returns boolean language sql stable security definer as
   $$select exists(select 1 from public.pengguna where id=auth.uid() and peran in ('admin','operator') and aktif)$$;
  create table public.tagihan(id uuid primary key,pendaftaran_id uuid,nominal bigint,pembayar text,status text);
  create table public.riwayat_verifikasi_pembayaran_pmb(
   id uuid primary key default gen_random_uuid(),tagihan_id uuid,tindakan text,status_sebelum text,status_sesudah text,
   nomor_referensi_keuangan text,nama_konfirmator_keuangan text,tanggal_bayar date,
   nominal_dikonfirmasi bigint,catatan text,petugas_id uuid);
 `);
 await db.exec(readFileSync('supabase/migrations/20261226180000_alasan_verifikasi_manual_wajib.sql','utf8'));
 await db.query("insert into public.pengguna values ($1,'operator',true)",[petugas]);
 await db.query("insert into public.tagihan values ($1,gen_random_uuid(),4250000,'calon','belum_bayar')",[tagihan]);
 await db.exec(`set test.uid='${petugas}';set role authenticated`);
 const jalankan=(alasan)=>db.query('select public.verifikasi_pembayaran_manual_pmb($1,$2,$3,current_date,$4,$5)',[tagihan,'MUTASI-UTDI-001','Keuangan UTDI',4250000,alasan]);
 await assert.rejects(jalankan(''),/alasan pengesahan/);
 await assert.rejects(jalankan('Transfer'),/alasan pengesahan/);
 await jalankan('Transfer diterima di rekening UTDI, dikonfirmasi Keuangan.');
 await db.exec('reset role');
 const hasil=await db.query('select t.status,r.catatan from public.tagihan t join public.riwayat_verifikasi_pembayaran_pmb r on r.tagihan_id=t.id where t.id=$1',[tagihan]);
 assert.equal(hasil.rows[0].status,'lunas');
 assert.match(hasil.rows[0].catatan,/Transfer diterima/);
 console.log('Verifikasi pembayaran manual: alasan wajib dan audit tersimpan.');
}finally{await db.close()}
