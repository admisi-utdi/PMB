import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const admin=id(1),operator=id(2),pemilik=id(3),lain=id(4),konfigurasi=id(5),gelombang=id(6),paket=id(7),paket2=id(8);
const query=(text,args=[])=>db.query(text,args);
const alasan='Bukti pengajuan KIP dan data keluarga sudah diperiksa.';
const form={kode_prodi_2:'BD',dasar_seleksi:'rapor',nisn:'0123456789',npsn:'12345678',nomor_kk:'1234567890123456',jenis_kelamin:'P',
 desil:'3',nama_ibu_kandung:'Ibu Uji',nama_ayah:'Ayah Uji',whatsapp_ibu:'+628123456789',
 rt:'01',rw:'02',dusun:'Dusun Uji',nilai_rapor_4:'87.5',nilai_rapor_5:'90'};
async function peran(role,actor=''){
 await db.exec('reset role');
 await query("select set_config('test.uid',$1,false)",[actor]);
 await db.exec('set role '+role);
}
function pindah(pendaftaran,data=form,pelaku=admin){
 return query('select public.koreksi_pembiayaan_kip_pmb($1,$2,$3,$4,$5)',[pelaku,pendaftaran,paket,data,alasan]);
}
async function pendaftar(p,invoice='belum_bayar',options={}){
 const {va=null,terkirim=false,audit=false,kode='IF'}=options;
 await query("insert into public.pendaftaran(id,pengguna_id,kode_prodi,konfigurasi_id,status,asal_sekolah,telepon,rincian_biaya,hasil_pembiayaan,nomor) values($1,$2,$3,$4,'dikirim','SMA Uji','+628123456780','{\"biaya_daftar\":100000}','langsung','2700001')",[p,pemilik,kode,konfigurasi]);
 await query("insert into public.data_awal_pendaftaran(pendaftaran_id,jalur_masuk,npsn,jenis_identitas,nomor_identitas) values($1,'non_rpl','12345678','nik','1234567890123434')",[p]);
 await query("insert into public.berkas_pendaftaran(pendaftaran_id,jenis,lokasi_berkas,nama_asli) values($1,'rapor',$2,'rapor.pdf')",[p,pemilik+'/rapor/'+p+'.pdf']);
 if(invoice){
  const r=await query("insert into public.tagihan(pendaftaran_id,jenis,status,nominal,nomor_keuangan,dikirim_keuangan_pada,rincian) values($1,'pendaftaran',$2,100000,$3,case when $4 then now() end,'[]') returning id",[p,invoice,va,terkirim]);
  if(audit)await query("insert into public.riwayat_verifikasi_pembayaran_pmb(tagihan_id) values($1)",[r.rows[0].id]);
  return r.rows[0].id;
 }
}
async function file(p,jenis,mime,adminId=admin){
 const ext=mime==='image/jpeg'?'jpg':mime==='image/png'?'png':'pdf';
 const lokasi=[adminId,'koreksi-kip',p,jenis,id(90)+'.'+ext].join('/');
 await query("insert into storage.objects values('berkas-pmb',$1,jsonb_build_object('mimetype',$2::text,'size',1200))",[lokasi,mime]);
 return {jenis,lokasi,nama:jenis+'.'+ext};
}
const goodDocs=async p=>[await file(p,'bukti_desil','application/pdf'),await file(p,'foto_rumah','image/jpeg')];

try{
 await db.exec(`
 create role authenticated; create role anon; create role service_role;
 create schema auth; create schema storage; grant usage on schema storage to authenticated;
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table pengguna(id uuid primary key,peran text,aktif boolean);
 create function public.calon_pmb_aktif() returns boolean language sql security definer as $$
  select exists(select 1 from public.pengguna where id=auth.uid() and peran='calon' and aktif)
 $$;
 create table konfigurasi_pmb(id uuid primary key,status text);
 create table program_studi(kode text primary key,jenjang text);
 create table pengaturan_prodi(konfigurasi_id uuid,kode_prodi text,seleksi text[]);
 create table sekolah_asal_pmb(npsn text primary key,nama text);
 create table pendaftaran(id uuid primary key,pengguna_id uuid,kode_prodi text,konfigurasi_id uuid,status text,nomor text,
  mundur_pada timestamptz,paket_biaya_id uuid,hasil_pembiayaan text,dasar_seleksi text,cara_kuliah text,asal_sekolah text,
  telepon text,rincian_biaya jsonb,gelombang_id uuid,seleksi_terverifikasi boolean,alumni_terverifikasi boolean);
 create table data_awal_pendaftaran(pendaftaran_id uuid primary key,jalur_masuk text,nisn text,npsn text,jenis_identitas text,nomor_identitas text,pembiayaan_diminati text);
 create table paket_biaya_pmb(id uuid primary key,konfigurasi_id uuid,kode_prodi text,aktif boolean,kelompok text,jalur text,kelas text,
  cara_kuliah text,hasil text,tunggu_hasil boolean,ipi_saat_daftar boolean,biaya_daftar bigint,gelombang_id uuid,program text);
 create table data_kip_pendaftaran(pendaftaran_id uuid primary key,kode_prodi_2 text,nisn text,jenis_kelamin text,telepon_calon text,
  telepon_orang_tua text,whatsapp_orang_tua text,nomor_kk text,nama_ibu_kandung text,nama_ayah text,telepon_seluler_ayah text,
  whatsapp_ayah text,telepon_seluler_ibu text,whatsapp_ibu text,rt text,rw text,dusun text,nilai_rapor_4 numeric,nilai_rapor_5 numeric,
  nilai_rapor_6 numeric,prestasi_khusus text);
 create table persyaratan_pmb(jenis text,nama text,wajib boolean,format_berkas text[]);
 create table berkas_pendaftaran(pendaftaran_id uuid,jenis text,lokasi_berkas text unique,nama_asli text,primary key(pendaftaran_id,jenis));
 create table storage.objects(bucket_id text,name text,metadata jsonb);
 alter table storage.objects enable row level security;
 create function storage.foldername(text) returns text[] language sql as $$select string_to_array($1,'/')$$;
 grant select on storage.objects,public.berkas_pendaftaran,public.pendaftaran to authenticated;
 create table tagihan(id uuid primary key default gen_random_uuid(),pendaftaran_id uuid,jenis text,status text,
  nominal bigint,nomor_keuangan text,dikirim_keuangan_pada timestamptz,rincian jsonb);
 create table riwayat_verifikasi_pembayaran_pmb(tagihan_id uuid);
 create table riwayat_pendaftaran(pendaftaran_id uuid,status text,catatan text,petugas_id uuid);
 create table koreksi_pilihan_pmb(pendaftaran_id uuid,sebelum jsonb,sesudah jsonb,alasan text,petugas_id uuid);
 create function public.gelombang_aktif_pmb(uuid) returns uuid language sql as $$select '${gelombang}'::uuid$$;
 create function public.hitung_paket_biaya_pmb(uuid,integer) returns jsonb language sql as $$
  select jsonb_build_object('biaya_daftar',0,'kelompok','kip','menunggu_hasil',true,'gelombang_id','${gelombang}'::uuid)
 $$;
 create function public.persyaratan_untuk_pilihan_klaim(uuid,text,uuid,text,text) returns setof public.persyaratan_pmb
  language sql as $$select * from public.persyaratan_pmb$$;
 create function public.kirim_pendaftaran_tahap2(jsonb,jsonb) returns uuid language sql as $$select '${id(99)}'::uuid$$;
 insert into public.pengguna values ('${admin}','admin',true),('${operator}','operator',true),('${pemilik}','calon',true),('${lain}','calon',true);
 insert into public.program_studi values ('IF','S1'),('BD','S1'),('MTI','S2');
 insert into public.konfigurasi_pmb values ('${konfigurasi}','terbit');
 insert into public.pengaturan_prodi values ('${konfigurasi}','IF',array['rapor']),('${konfigurasi}','BD',array['rapor']);
 insert into public.sekolah_asal_pmb values ('12345678','SMA Uji');
 insert into public.paket_biaya_pmb values
 ('${paket}','${konfigurasi}','IF',true,'kip','non_rpl','reguler','tatap_muka','menunggu',true,false,0,null,'KIP'),
 ('${paket2}','${konfigurasi}','BD',true,'kip','non_rpl','reguler','tatap_muka','menunggu',true,false,0,null,'KIP');
 insert into public.persyaratan_pmb values
 ('rapor','Rapor',true,array['application/pdf']),('bukti_desil','Bukti Desil',true,array['application/pdf']),
 ('foto_rumah','Foto rumah',true,array['image/jpeg']);
 `);
 await db.exec(readFileSync('supabase/migrations/20261228022559_koreksi_pembiayaan_kip.sql','utf8'));

 const p=id(10),paid=id(11),va=id(12),sent=id(13),audit=id(14),s2=id(15),invalid=id(16);
 const tagihan=await pendaftar(p);
 await pendaftar(paid,'lunas');await pendaftar(va,'belum_bayar',{va:'VA-UJI'});
 await pendaftar(sent,'belum_bayar',{terkirim:true});await pendaftar(audit,'belum_bayar',{audit:true});
 await pendaftar(s2,null,{kode:'MTI'});await pendaftar(invalid);
 const berkas=await goodDocs(p);
 const keuangan=new Map();
 for(const x of [paid,va,sent,audit])keuangan.set(x,await goodDocs(x));
 const palsu=[await file(invalid,'bukti_desil','image/jpeg'),await file(invalid,'foto_rumah','image/jpeg')];

 await peran('authenticated',pemilik);
 assert.equal((await query('select name from storage.objects')).rows.length,0);
 await assert.rejects(pindah(p,{...form,berkas}),/permission denied/);

 await peran('service_role');
 await assert.rejects(pindah(p,{...form,berkas},operator),/hanya dapat dilakukan Admin/);
 await assert.rejects(pindah(p,{...form,desil:'5',berkas}),/Konfirmasikan Desil/);
 await assert.rejects(pindah(p,{...form,kode_prodi_2:'IF',berkas}),/Pilih prodi kedua/);
 await assert.rejects(pindah(p,form),/Unggah bukti Desil/);
 await assert.rejects(pindah(p,{...form,berkas:[berkas[0]]}),/Foto rumah/);
 await assert.rejects(pindah(invalid,{...form,berkas:palsu}),/formatnya tidak cocok/);
 await assert.rejects(pindah(invalid,{...form,berkas}),/formatnya tidak cocok/);
 await assert.rejects(pindah(s2,form),/tersedia untuk calon S1/);
 for(const [x,dok] of keuangan)await assert.rejects(pindah(x,{...form,berkas:dok}),/Rekonsiliasi Keuangan/);

 await db.exec('reset role');
 assert.equal((await query("select count(*)::int as jumlah from public.berkas_pendaftaran where jenis<>'rapor'")).rows[0].jumlah,0);
 assert.equal((await query('select count(*)::int as jumlah from public.data_kip_pendaftaran')).rows[0].jumlah,0);
 assert.equal((await query('select nominal from public.tagihan where id=$1',[tagihan])).rows[0].nominal,100000);

 await peran('service_role');await pindah(p,{...form,berkas});
 await assert.rejects(pindah(p,{...form,berkas}),/tersedia untuk calon S1/);
 await db.exec('reset role');
 const hasil=(await query('select paket_biaya_id,hasil_pembiayaan,nomor,status,rincian_biaya from public.pendaftaran where id=$1',[p])).rows[0];
 assert.deepEqual([hasil.paket_biaya_id,hasil.hasil_pembiayaan,hasil.nomor,hasil.status,hasil.rincian_biaya.biaya_daftar],
  [paket,'menunggu','2700001','dikirim',0]);
 const biaya=(await query('select nominal,status,rincian from public.tagihan where id=$1',[tagihan])).rows[0];
 assert.equal(biaya.nominal,0);assert.equal(biaya.status,'belum_bayar');assert.equal(biaya.rincian[0].nominal_sebelum,100000);
 const kip=(await query('select kode_prodi_2,telepon_orang_tua,whatsapp_orang_tua,nama_ibu_kandung from public.data_kip_pendaftaran where pendaftaran_id=$1',[p])).rows[0];
 assert.deepEqual(kip,{kode_prodi_2:'BD',telepon_orang_tua:'+628123456789',whatsapp_orang_tua:'+628123456789',nama_ibu_kandung:'Ibu Uji'});
 const catatan=(await query('select sebelum,sesudah from public.koreksi_pilihan_pmb where pendaftaran_id=$1',[p])).rows[0];
 assert.deepEqual([catatan.sebelum.pembiayaan,catatan.sesudah.pembiayaan,catatan.sesudah.desil],['Mandiri','KIP Kuliah','3']);

 await peran('authenticated',pemilik);
 assert.equal((await query('select name from storage.objects')).rows.length,2);
 const asli={...form,jenis_identitas:'nik',paket_biaya_id:paket,konfigurasi_id:konfigurasi,kode_prodi:'IF',
  telepon_calon:'+628123456780',telepon_orang_tua:'+628123456789',whatsapp_orang_tua:'+628123456789'};
 await assert.rejects(query('select public.kirim_pendaftaran_kip($1,$2)',[{...asli,nilai_rapor_5:'110'},{}]),/maksimal 100/);
 assert.equal((await query('select public.kirim_pendaftaran_kip($1,$2)',[asli,{}])).rows[0].kirim_pendaftaran_kip,id(99));
 await peran('authenticated',lain);
 assert.equal((await query('select name from storage.objects')).rows.length,0);
 console.log('Lulus: Mandiri ke KIP, validasi berkas dan Desil, pembayaran terkunci, audit, akses dokumen pribadi, dan pendaftaran KIP reguler.');
}finally{await db.close()}
