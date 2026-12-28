import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const periode=uid(1),gelombang=uid(2),rpl=uid(3),kip=uid(4),karyawan=uid(5),rplS2=uid(6);
const admin=uid(7),operator=uid(8),calon=uid(9);
const query=(sql,args=[])=>db.query(sql,args);
async function sebagai(id){
 await db.exec('reset role');
 await query("select set_config('test.uid',$1,false)",[id]);
 await db.exec('set role authenticated');
}
const alasan='Perubahan jalur berdasarkan pemeriksaan dokumen Admisi.';
function koreksi(id,{paket=null,seleksi='rapor',prodi='IF',verifikasi=true,rpc='koreksi_jalur_pmb'}={}){
 const args=[id,prodi,seleksi,'tatap_muka',paket,'Calon Uji','+628123456789','Sekolah Uji',alasan];
 if(rpc==='koreksi_jalur_pmb')args.push(verifikasi);
 return query('select public.'+rpc+'('+args.map((_,i)=>'$'+(i+1)).join(',')+')',args);
}
async function daftar(id,{paket=null,status='dikirim',jalur='non_rpl',bayar='belum_bayar',nominal=100000,va=null,terkirim=false,prodi='IF',sks=null}={}){
 await query(`insert into pendaftaran(id,kode_prodi,konfigurasi_id,gelombang_id,paket_biaya_id,dasar_seleksi,cara_kuliah,status,
  nama,telepon,asal_sekolah,rincian_biaya,sks_anvullen) values($1,$2,$3,$4,$5,$6,'tatap_muka',$7,'Calon Uji','+628111111111','Sekolah Uji','{}',$8)`,
  [id,prodi,periode,gelombang,paket,jalur==='rpl'?'asesmen_rpl':'rapor',status,sks]);
 await query("insert into data_awal_pendaftaran values($1,$2,'{\"jalur_masuk\":\"awal\"}')",[id,jalur]);
 if(nominal!==null)await query("insert into tagihan(pendaftaran_id,jenis,nominal,status,nomor_keuangan,dikirim_keuangan_pada,rincian) values($1,'pendaftaran',$2,$3,$4,case when $5 then now() end,jsonb_build_array(jsonb_build_object('nominal',$2::bigint)))",[id,nominal,bayar,va,terkirim]);
}

try{
 await db.exec(`
 create role authenticated; create role anon; create schema auth;
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table pengguna(id uuid primary key,peran text);
 create function public.petugas_pmb() returns boolean language sql security definer as $$select exists(select 1 from public.pengguna where id=auth.uid() and peran in ('admin','operator'))$$;
 create function public.admin_pmb() returns boolean language sql security definer as $$select exists(select 1 from public.pengguna where id=auth.uid() and peran='admin')$$;
 create table program_studi(kode text primary key,jenjang text);
 create table konfigurasi_pmb(id uuid primary key,status text,semester_masuk text);
 create table pengaturan_prodi(konfigurasi_id uuid,kode_prodi text,dibuka boolean,seleksi text[],cara_kuliah text[]);
 create table paket_biaya_pmb(id uuid primary key,konfigurasi_id uuid,kode_prodi text,aktif boolean,kelompok text,jalur text,hasil text,
  tunggu_hasil boolean,pembayar text,ipi_saat_daftar boolean,gelombang_id uuid,cara_kuliah text,biaya_daftar int);
 create table pendaftaran(id uuid primary key,kode_prodi text,konfigurasi_id uuid,gelombang_id uuid,paket_biaya_id uuid,
  dasar_seleksi text,cara_kuliah text,status text,mundur_pada timestamptz,nama text,telepon text,asal_sekolah text,rincian_biaya jsonb,
  alumni_utdi boolean,seleksi_terverifikasi boolean,alumni_terverifikasi boolean,verifikasi_biaya_s2 boolean,
  kategori_biaya_s2 text,klaim_biaya_s2 text,cara_bayar_s2 text,sks_anvullen int,hasil_pembiayaan text default 'langsung');
 create table data_awal_pendaftaran(pendaftaran_id uuid primary key,jalur_masuk text,pilihan_saat_daftar jsonb);
 create table tagihan(id uuid primary key default gen_random_uuid(),pendaftaran_id uuid,jenis text,nominal bigint,
  status text default 'belum_bayar',nomor_keuangan text,dikirim_keuangan_pada timestamptz,pembayar text default 'calon',jatuh_tempo timestamptz,rincian jsonb);
 create table persyaratan_pmb(jenis text,nama text,wajib boolean,jalur text);
 create table berkas_pendaftaran(pendaftaran_id uuid,jenis text);
 create table riwayat_pendaftaran(pendaftaran_id uuid,status text,catatan text,petugas_id uuid);
 create table koreksi_pilihan_pmb(pendaftaran_id uuid,sebelum jsonb,sesudah jsonb,alasan text,petugas_id uuid);
 create function gelombang_aktif_pmb(uuid) returns uuid language sql as $$select '${gelombang}'::uuid$$;
 create function hitung_biaya_pmb(uuid,text) returns jsonb language sql as $$select jsonb_build_object('biaya_daftar',100000,'gelombang_id',public.gelombang_aktif_pmb($1))$$;
 create function hitung_biaya_s2(uuid,text,text,text) returns jsonb language sql as $$select '{"biaya_daftar":100000}'::jsonb$$;
 create function simulasi_potongan_spa(uuid,text,text,boolean) returns jsonb language sql as $$select '{}'::jsonb$$;
 create function hitung_paket_biaya_pmb(uuid,int) returns jsonb language sql as $$
 select jsonb_build_object('biaya_daftar',biaya_daftar,'gelombang_id',public.gelombang_aktif_pmb(konfigurasi_id),'menunggu_asesmen',jalur='rpl' and $2 is null)
 from public.paket_biaya_pmb where id=$1$$;
 create function persyaratan_untuk_pilihan_klaim(uuid,text,uuid,text,text) returns setof persyaratan_pmb language sql as $$
 select r.* from public.persyaratan_pmb r where r.jalur=coalesce((select p.jalur from public.paket_biaya_pmb p where p.id=$3),'non_rpl')$$;
 insert into program_studi values ('IF','S1'),('SI','S1'),('MTI','S2');
 insert into pengguna values ('${admin}','admin'),('${operator}','operator'),('${calon}','calon');
 insert into konfigurasi_pmb values ('${periode}','terbit','ganjil');
 insert into pengaturan_prodi values ('${periode}','IF',true,array['rapor','prestasi'],array['tatap_muka']),
 ('${periode}','SI',true,array['rapor'],array['tatap_muka']),('${periode}','MTI',true,array['seleksi_s2'],array['tatap_muka']);
 insert into paket_biaya_pmb values
 ('${rpl}','${periode}','IF',true,'rpl','rpl','langsung',false,'calon',false,null,'tatap_muka',350000),
 ('${kip}','${periode}','IF',true,'kip','non_rpl','menunggu',true,'calon',false,null,'tatap_muka',0),
 ('${karyawan}','${periode}','IF',true,'karyawan','non_rpl','langsung',false,'calon',false,null,'tatap_muka',100000),
 ('${rplS2}','${periode}','MTI',true,'rpl','rpl','langsung',false,'calon',false,null,'tatap_muka',350000);
 insert into persyaratan_pmb values ('rapor','Rapor',true,'non_rpl'),('transkrip_terakhir','Transkrip',true,'rpl');
 `);
 await db.exec(readFileSync('supabase/migrations/20261228010139_koreksi_jalur_s1.sql','utf8'));
 await daftar(uid(11));
 await daftar(uid(12),{paket:rpl,jalur:'rpl',nominal:350000,sks:12});
 await daftar(uid(13),{bayar:'lunas'});
 await daftar(uid(14),{va:'VA-UJI'});
 await daftar(uid(15),{terkirim:true});
 await daftar(uid(16),{status:'diterima'});
 await daftar(uid(17),{paket:kip,nominal:null});
 await daftar(uid(18),{prodi:'MTI'});
 await daftar(uid(19),{nominal:null});
 await daftar(uid(20),{paket:rpl,jalur:'rpl',nominal:350000,sks:8});
 await query("insert into berkas_pendaftaran values($1,'rapor'),($2,'transkrip_terakhir')",[uid(12),uid(19)]);

 await sebagai(calon);
 await assert.rejects(koreksi(uid(11),{paket:rpl}),/Hanya admin atau operator/);
 await sebagai(operator);
 await assert.rejects(koreksi(uid(11),{paket:rpl}),/hanya dapat dilakukan Admin/);
 await koreksi(uid(11),{rpc:'koreksi_pilihan_pmb'});
 await assert.rejects(koreksi(uid(11),{paket:rpl,rpc:'koreksi_pilihan_pmb'}),/tidak sesuai jalur/);

 await sebagai(admin);
 await assert.rejects(koreksi(uid(11),{paket:rpl,verifikasi:false}),/Konfirmasi hasil pemeriksaan/);
 await assert.rejects(koreksi(uid(11),{paket:kip}),/jalur akademik yang berbeda/);
 for(const n of [13,14,15])await assert.rejects(koreksi(uid(n),{paket:rpl}),/direkonsiliasi Keuangan/);
 await assert.rejects(koreksi(uid(16),{paket:rpl}),/sebelum keputusan penerimaan/);
 await assert.rejects(koreksi(uid(17),{paket:rpl}),/tersedia untuk S1/);
 await assert.rejects(koreksi(uid(18),{paket:rplS2,prodi:'MTI'}),/tersedia untuk S1/);
 await assert.rejects(koreksi(uid(20),{paket:karyawan,seleksi:'salah'}),/Dasar seleksi/);
 await koreksi(uid(11),{paket:rpl});
 await koreksi(uid(12),{verifikasi:false});
 await koreksi(uid(19),{paket:rpl,verifikasi:false});
 await koreksi(uid(20),{paket:karyawan,seleksi:'prestasi'});

 await db.exec('reset role');
 const read=async id=>(await query(`select a.jalur_masuk,a.pilihan_saat_daftar,p.paket_biaya_id,p.dasar_seleksi,p.sks_anvullen,p.rincian_biaya,
  t.nominal,t.rincian from pendaftaran p join data_awal_pendaftaran a on a.pendaftaran_id=p.id join tagihan t on t.pendaftaran_id=p.id where p.id=$1`,[id])).rows[0];
 const keRpl=await read(uid(11));
 assert.equal(keRpl.jalur_masuk,'rpl');
 assert.equal(keRpl.dasar_seleksi,'asesmen_rpl');
 assert.equal(keRpl.nominal,350000);
 assert.equal(keRpl.rincian[0].nominal,350000);
 assert.equal(keRpl.rincian_biaya.menunggu_asesmen,true);
 assert.equal(keRpl.pilihan_saat_daftar.jalur_masuk,'awal');
 const audit=(await query("select sesudah,sebelum from koreksi_pilihan_pmb where pendaftaran_id=$1 and sesudah->>'jalur_masuk'='rpl'",[uid(11)])).rows[0];
 assert.equal(audit.sebelum.jalur_masuk,'non_rpl');
 assert.deepEqual(audit.sesudah.berkas_belum_tersedia,['Transkrip']);
 assert.equal(audit.sesudah.berkas_diperiksa_petugas,true);

 const keReguler=await read(uid(12));
 assert.equal(keReguler.jalur_masuk,'non_rpl');
 assert.equal(keReguler.paket_biaya_id,null);
 assert.equal(keReguler.sks_anvullen,null);
 assert.equal(keReguler.nominal,100000);
 assert.equal((await read(uid(19))).nominal,350000);
 const keKaryawan=await read(uid(20));
 assert.equal(keKaryawan.paket_biaya_id,karyawan);
 assert.equal(keKaryawan.dasar_seleksi,'prestasi');
 assert.equal(keKaryawan.sks_anvullen,null);
 assert.equal((await read(uid(13))).nominal,100000);
 console.log('Lulus: pindah jalur dua arah, peran, berkas, riwayat, tagihan, tarif, asesmen, KIP, dan S2.');
}finally{await db.close()}
