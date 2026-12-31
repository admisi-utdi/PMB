import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const q=(sql,args=[])=>db.query(sql,args);
const admin=id(1),owner=id(2),other=id(3),p=id(4),period=id(5),draft=id(6),s2=id(7);
const become=actor=>q("select set_config('test.uid',$1,false)",[actor]);
const file=(jenis,name)=>({jenis,lokasi:owner+'/drive/'+name,nama:name});
const review=(pendaftaran=p)=>q('select * from berkas_tahap3_pmb($1)',[pendaftaran]).then(r=>r.rows);
const drive=(doc,pendaftaran=null)=>q(
 'insert into unggahan_drive_pmb(pengguna_id,pendaftaran_id,lokasi_berkas,jenis,mime,nama_asli,id_drive) values($1,$2,$3,$4,$5,$6,$6)',
 [owner,pendaftaran,doc.lokasi,doc.jenis,doc.nama.endsWith('.jpg')?'image/jpeg':'application/pdf',doc.nama]);

try{
 await db.exec(`
 create role anon; create role authenticated; create role service_role;
 create schema auth; create schema pmb_private; create schema storage;
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 create table pengguna(id uuid primary key,peran text);
 create function admin_pmb() returns boolean language sql as $$select exists(select 1 from public.pengguna where id=auth.uid() and peran='admin')$$;
 create function calon_pmb_aktif() returns boolean language sql as $$select exists(select 1 from public.pengguna where id=auth.uid() and peran='calon')$$;
 create table konfigurasi_pmb(id uuid primary key,status text,terbit_pada timestamptz,tahun_akademik_mulai int default 2027,kelompok_periode_id uuid);
 create table program_studi(kode text primary key,nama text,jenjang text);
 create table gelombang_pmb(id uuid primary key,nama text);
 create table paket_biaya_pmb(id uuid primary key,konfigurasi_id uuid,kode_prodi text,nama text,kelompok text,kelas text,jalur text,program text,hasil text,gelombang_id uuid,aktif boolean);
 create table persyaratan_pmb(id uuid primary key default gen_random_uuid(),konfigurasi_id uuid,jenis text,nama text,keterangan text,
  jenjang text,jalur text,kelompok text,dasar_seleksi text,kode_prodi text,paket_id uuid,klaim_s2 text,kelas text,format_berkas text[],wajib boolean default true,aktif boolean default true,urutan int);
 create table pendaftaran(id uuid primary key,pengguna_id uuid,kode_prodi text,konfigurasi_id uuid,paket_biaya_id uuid,
  nomor text,nama text,dasar_seleksi text,klaim_biaya_s2 text,status text,mundur_pada timestamptz,asal_sekolah text,hasil_pembiayaan text,rincian_biaya jsonb default '{}');
 create table data_awal_pendaftaran(pendaftaran_id uuid primary key,jalur_masuk text,jenis_sekolah text,jurusan_sekolah text,tahun_lulus int,nisn text,nisn_pengganti boolean,jenis_identitas text,nomor_identitas text);
 create table data_kip_pendaftaran(pendaftaran_id uuid primary key,nisn text,kode_prodi_2 text);
 create table registrasi_lanjutan(pendaftaran_id uuid primary key,jumlah_saudara_kandung int,jenis_pendidikan text,
  jurusan_atau_prodi text,nomor_ijazah text,tahun_lulus int,nama_wali text,telepon_wali text,kelengkapan_s1_pada timestamptz,diperbarui_pada timestamptz default now());
 create table penerbitan_nim_pmb(pendaftaran_id uuid primary key,status_nim text,diaktivasi_pada timestamptz);
 create table berkas_pendaftaran(id uuid primary key default gen_random_uuid(),pendaftaran_id uuid,jenis text,lokasi_berkas text unique,nama_asli text,diunggah_pada timestamptz default now(),unique(pendaftaran_id,jenis));
 create table unggahan_drive_pmb(pengguna_id uuid,pendaftaran_id uuid,pengunggah_admin_id uuid,lokasi_berkas text unique,jenis text,mime text,nama_asli text,id_drive text unique);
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
 const reuse=readdirSync('supabase/migrations').find(name=>name.endsWith('_pakai_ulang_berkas_pmb.sql'));
 assert(reuse,'Migrasi penggunaan ulang berkas tidak ditemukan');
 for(const migration of [
  '20261229210000_seleksi_dan_berkas_kip.sql',
  '20261229211000_pendaftaran_kip_tanpa_pilihan_seleksi.sql',
  '20261229212000_detail_dan_biaya_daftar_kip.sql',
  '20261229213000_antrean_terpadu_kip.sql',
  '20261230045951_berkas_khusus_kip_pdf.sql',
  '20261230052259_panduan_pendaftaran_kip.sql',
  reuse,
 ]) await db.exec(readFileSync('supabase/migrations/'+migration,'utf8'));
 await db.exec(`
  alter table pengguna add column aktif boolean default true;
  alter table data_awal_pendaftaran add column email text default 'calon@example.invalid';
  create table if not exists public.antrean_penataan_drive_pmb(pendaftaran_id uuid primary key,status text default 'menunggu',versi int default 1,percobaan int default 0,coba_pada timestamptz,terkunci_sampai timestamptz,galat text,diperbarui_pada timestamptz);
  create table public.surat_penerimaan_pmb(pendaftaran_id uuid primary key,otomatis_kip boolean default false);
 `);
 await db.exec(readFileSync('supabase/migrations/20261230135700_notifikasi_pendaftaran_dan_perbaikan.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20270102090000_kip_bukti_sosial_dan_rapor_lengkap.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20270102093000_prioritas_desil_kip_1_4.sql','utf8'));
 await db.exec('create trigger antrikan_surat_penerimaan_pmb after update of status on public.pendaftaran for each row execute function public.antrikan_surat_penerimaan_pmb()');
 const ambil=pendaftaran=>q('select ambil_email_calon_pmb($1) tugas',[pendaftaran]).then(r=>r.rows[0].tugas);
 const selesai=(t,hasil)=>q('select selesaikan_email_calon_pmb($1,$2,$3) ok',[t.id,t.kunci,hasil]).then(r=>r.rows[0].ok);
 const percepat=t=>q('update pmb_private.email_calon_pmb set coba_pada=now() where id=$1',[t.id]);
 assert.equal(await ambil(null),null,'Jangan kirim ulang untuk data lama');
 for(const role of ['anon','authenticated','service_role']){
  for(const rpc of ['ambil_email_calon_pmb(uuid)','selesaikan_email_calon_pmb(uuid,uuid,text)']){
   assert.equal((await q("select has_function_privilege($1,$2,'EXECUTE') ok",[role,rpc])).rows[0].ok,role==='service_role');
  }
 }
 await db.exec('begin');
 const pBaru=id(991);
 await q(`insert into pendaftaran(id,pengguna_id,kode_prodi,konfigurasi_id,nomor,nama,status,rincian_biaya) values($1,$2,'MR',$3,'2700991','Uji email','dikirim','{"biaya_daftar":100000}')`,[pBaru,owner,period]);
 await q("insert into data_awal_pendaftaran(pendaftaran_id,jalur_masuk) values($1,'non_rpl')",[pBaru]);
 const suratBaru=await ambil(pBaru);
 assert.equal(suratBaru.jenis,'pendaftaran');assert.equal(suratBaru.prodi,'S1 Manajemen Ritel');
 assert.equal(suratBaru.biayaDaftar,100000);assert.equal(suratBaru.email,'calon@example.invalid');
 assert.equal(await ambil(pBaru),null);
 assert.equal(await selesai({...suratBaru,kunci:other},'terkirim'),false);
 assert.equal(await selesai(suratBaru,'gagal'),true);assert.equal(await ambil(pBaru),null);
 await percepat(suratBaru);
 const ulang=await ambil(pBaru);
 assert.notEqual(ulang.kunci,suratBaru.kunci);
 assert.equal(await selesai(ulang,'terkirim'),true);assert.equal(await ambil(pBaru),null);
 for(let i=0;i<2;i++) await q("update pendaftaran set status='diterima' where id=$1",[pBaru]);
 assert.deepEqual((await q('select otomatis_kip,otomatis_pmb from surat_penerimaan_pmb where pendaftaran_id=$1',[pBaru])).rows,[{otomatis_kip:false,otomatis_pmb:true}]);
 assert.equal((await q('select versi from antrean_penataan_drive_pmb where pendaftaran_id=$1',[pBaru])).rows[0].versi,1);
 await db.exec('rollback');
 await q("update persyaratan_pmb set aktif=false where konfigurasi_id=$1 and jenis='surat_bebas_narkoba'",[period]);
 const foto=file('pas_foto','foto.jpg'),kk=file('kartu_keluarga','kk.pdf'),baru=file('kartu_keluarga','baru.pdf');
 for(const berkas of [foto,kk,baru]) await drive(berkas);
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
 const periksa=(r,status,catatan,pendaftaran=p)=>q('select periksa_berkas_tahap3_pmb($1,$2,$3,$4,$5)',[pendaftaran,r.berkas_id,r.revisi,status,catatan]);
 await assert.rejects(periksa(awal,'sesuai',''),/Admin aktif/);
 await become(admin);
 assert.equal((await q('select menunggu from antrean_berkas_tahap3_pmb()')).rows[0].menunggu,2);
 await assert.rejects(periksa(awal,'perbaiki',''),/catatan/);
 await periksa(awal,'perbaiki','Unggah foto KK yang lebih jelas.');
 const pesanKK=await ambil(p);
 assert.equal(pesanKK.jenis,'koreksi_tahap3');assert.equal(pesanKK.jenisBerkas,'kartu_keluarga');
 assert.equal(pesanKK.catatan,'Unggah foto KK yang lebih jelas.');
 assert.equal(await selesai(pesanKK,'gagal'),true);await percepat(pesanKK);
 await assert.rejects(periksa(awal,'sesuai',''),/Berkas sudah berubah/);
 await become(owner);
 assert.equal((await review()).find(r=>r.jenis==='kartu_keluarga').status,'perbaiki');
 await q('select kirim_perbaikan_tahap3_pmb($1,$2)',[p,JSON.stringify([baru])]);
 const pengganti=(await review()).find(r=>r.jenis==='kartu_keluarga');
 const usang=await ambil(p);
 assert.equal(usang.jenis,'lewati');assert.equal(usang.email,undefined);assert.equal(await selesai(usang,'lewati'),true);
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

 // Berkas KIP yang sama boleh dipakai ulang, kecuali rapor PMB yang tidak lengkap.
 const kip=id(8),paket=id(9),fotoKip=file('pas_foto','kip-foto.jpg'),kkKip=file('kip_pasca_kk','kip-kk.pdf');
 const rapor=file('rapor','kip-rapor.pdf'),raporKip=file('kip_pasca_rapor','kip-rapor-lengkap.pdf'),surat=file('surat_bebas_narkoba','kip-narkoba.pdf');
 const desil=file('bukti_desil','kip-desil.pdf'),prestasi=file('prestasi','kip-prestasi.pdf');
 const ijazah={jenis:'ijazah_skl',nama:'ijazah.pdf',lokasi:owner+'/ijazah_skl/ijazah.pdf'};
 await q("update persyaratan_pmb set aktif=true where konfigurasi_id=$1 and jenis='surat_bebas_narkoba'",[period]);
 await q("insert into persyaratan_pmb(konfigurasi_id,tahap,jenis,nama,kelompok,format_berkas) values($1,2,'rapor','Rapor','kip',array['application/pdf','image/jpeg'])",[period]);
 await q("update persyaratan_pmb set aktif=false where konfigurasi_id=$1 and tahap=4 and jenis not in ('kip_pasca_kk','kip_pasca_rapor','kip_pasca_desil','kip_pasca_prestasi','kip_pasca_ijazah_skl')",[period]);
 await q("insert into paket_biaya_pmb(id,konfigurasi_id,kode_prodi,kelompok,jalur,kelas,hasil,aktif) values($1,$2,'MR','kip','non_rpl','reguler','lolos',true)",[paket,period]);
 await q("insert into pendaftaran(id,pengguna_id,kode_prodi,konfigurasi_id,nomor,nama,status,asal_sekolah,hasil_pembiayaan,paket_biaya_id) values($1,$2,'MR',$3,'2700003','Calon KIP','diperiksa','SMA Uji','menunggu',$4)",[kip,owner,period,paket]);
 await q("insert into data_awal_pendaftaran(pendaftaran_id,jalur_masuk,jenis_sekolah,jurusan_sekolah,nisn) values($1,'non_rpl','SMA','IPA',$2)",[kip,data.nisn]);
 await q('insert into data_kip_pendaftaran(pendaftaran_id,nisn) values($1,$2)',[kip,data.nisn]);
 assert((await review(kip)).every(b=>!b.berkas_id),'Berkas pendaftaran lain pemilik yang sama tidak boleh ikut');
 const tahap2={};
 for(const b of [fotoKip,rapor,desil,prestasi,ijazah]){
  if(b===ijazah) await q("insert into storage.objects values('berkas-pmb',$1,$2)",[b.lokasi,{mimetype:'application/pdf',size:1234}]);
  else await drive(b,kip);
  tahap2[b.jenis]=(await q('insert into berkas_pendaftaran(pendaftaran_id,jenis,lokasi_berkas,nama_asli) values($1,$2,$3,$4) returning id',[kip,b.jenis,b.lokasi,b.nama])).rows[0].id;
 }
 await drive(kkKip);
 await drive(surat);
 await q("insert into pmb_private.kip_seleksi_pmb(pendaftaran_id,dicalonkan_pada,versi_berkas,prodi_dicalonkan) values($1,now(),$2,'MR')",[kip,period]);
 const berkasKip=jenis=>q('select * from berkas_pencalonan_kip_pmb($1) where jenis=$2',[kip,jenis]).then(r=>r.rows[0]);
 // Format di tahap tujuan tetap berlaku meskipun nama asli berakhiran .pdf.
 await db.exec('begin');
 await q("update unggahan_drive_pmb set mime='image/jpeg' where lokasi_berkas=$1",[rapor.lokasi]);
 assert.equal((await berkasKip('kip_pasca_rapor')).status,'belum_unggah');
 await db.exec('rollback');
 assert.equal((await berkasKip('kip_pasca_rapor')).status,'belum_unggah','Rapor PMB tidak boleh menjadi rapor KIP');
 assert.equal((await q("select * from aturan_unggah_kip_pmb($1,$2,'kip_pasca_rapor')",[kip,owner])).rows.length,1);
 await drive(raporKip);
 await q('select kirim_berkas_pencalonan_kip_pmb($1,$2)',[kip,JSON.stringify([raporKip])]);
 const raporPencalonan=await berkasKip('kip_pasca_rapor');
 assert.notEqual(raporPencalonan.berkas_id,tahap2.rapor,'Rapor KIP memakai berkas tersendiri');
 assert.equal(raporPencalonan.status,'menunggu');
 const panduan=()=>q('select panduan_kip_calon_pmb($1) data',[kip]).then(r=>r.rows[0].data.syarat);
 const bawaan=[raporPencalonan];
 for(const [asal,tujuan] of [['bukti_desil','kip_pasca_desil'],['prestasi','kip_pasca_prestasi'],['ijazah_skl','kip_pasca_ijazah_skl']]){
  const b=await berkasKip(tujuan);
  assert.equal(b.berkas_id,tahap2[asal]);
  bawaan.push(b);
 }
 assert.equal((await panduan()).filter(b=>b.status==='menunggu').length,4);
 assert.equal((await q("select * from aturan_unggah_kip_pmb($1,$2,'kip_pasca_rapor')",[kip,owner])).rows.length,1,'Rapor KIP bisa diganti sebelum dinyatakan sesuai');
 await q('select kirim_berkas_pencalonan_kip_pmb($1,$2)',[kip,JSON.stringify([kkKip])]);
 const pertama=await berkasKip('kip_pasca_kk');
 assert.equal(pertama.status,'menunggu');
 await become(admin);
 const periksaKip=(b,status,catatan='')=>q('select periksa_berkas_pencalonan_kip_pmb($1,$2,$3,$4,$5)',[kip,b.berkas_id,b.revisi,status,catatan]);
 // Uji jalur perbaikan di transaksi terpisah, kemudian lanjutkan jalur verifikasi biasa.
 await db.exec('begin');
 await periksaKip(raporPencalonan,'perbaiki','Lampirkan halaman yang kurang.');
 const pesanKip=await ambil(kip);
 assert.equal(pesanKip.jenis,'koreksi_kip');assert.equal(pesanKip.jenisBerkas,'kip_pasca_rapor');
 assert.equal(pesanKip.catatan,'Lampirkan halaman yang kurang.');
 assert.equal(await selesai(pesanKip,'gagal'),true);await percepat(pesanKip);
 await become(owner);
 assert.equal((await berkasKip('kip_pasca_rapor')).status,'perbaiki');
 const gantiRapor=file('kip_pasca_rapor','kip-rapor-perbaikan.pdf');
 await drive(gantiRapor);
 await q('select kirim_berkas_pencalonan_kip_pmb($1,$2)',[kip,JSON.stringify([gantiRapor])]);
 const diperbaiki=await berkasKip('kip_pasca_rapor');
 assert.equal((await ambil(kip)).jenis,'lewati');
 assert.equal(diperbaiki.status,'menunggu');
 assert.equal(diperbaiki.lokasi_berkas,gantiRapor.lokasi);
 assert.equal((await q('select lokasi_berkas from berkas_pendaftaran where id=$1',[tahap2.rapor])).rows[0].lokasi_berkas,rapor.lokasi);
 await db.exec('rollback');
 for(const b of [...bawaan,pertama]){
  await periksaKip(b,'sesuai');
 }
 assert.equal((await berkasKip('kip_pasca_rapor')).status,'sesuai');
 assert.equal((await q('select pmb_private.berkas_kip_siap($1) siap',[kip])).rows[0].siap,true);
 const sesuai=await berkasKip('kip_pasca_kk');
 assert.equal(sesuai.status,'sesuai');
 await q('update pmb_private.kip_seleksi_pmb set ditetapkan_pada=now() where pendaftaran_id=$1',[kip]);
 assert.equal(await ambil(kip),null);
 assert.equal((await q('select * from surat_penerimaan_pmb where pendaftaran_id=$1',[kip])).rows.length,0);
 await q(`update pendaftaran set status='diterima',hasil_pembiayaan='lolos',rincian_biaya='{"kelompok":"kip"}' where id=$1`,[kip]);
 assert.deepEqual((await q('select otomatis_kip,otomatis_pmb from surat_penerimaan_pmb where pendaftaran_id=$1',[kip])).rows,[{otomatis_kip:true,otomatis_pmb:false}]);
 await q("insert into penerbitan_nim_pmb values($1,'berlaku',null)",[kip]);
 await become(other);
 await assert.rejects(review(kip),/Pendaftaran tidak tersedia/);
 await assert.rejects(berkasKip('kip_pasca_rapor'),/Pendaftaran tidak tersedia/);
 await become(owner);
 const tahap3=Object.fromEntries((await review(kip)).map(r=>[r.jenis,r]));
 assert.equal(tahap3.pas_foto.berkas_id,tahap2.pas_foto);
 assert.equal(tahap3.pas_foto.status,'menunggu');
 assert.equal(tahap3.kartu_keluarga.berkas_id,sesuai.berkas_id);
 assert.equal(tahap3.kartu_keluarga.lokasi_berkas,kkKip.lokasi);
 assert.equal(tahap3.kartu_keluarga.status,'sesuai');
 assert.equal(tahap3.kartu_keluarga.revisi,null);
 assert.equal((await q("select * from aturan_unggah_tahap3_pmb($1,$2,'kartu_keluarga')",[kip,owner])).rows.length,0);
 assert.equal(tahap3.surat_bebas_narkoba.status,'belum_unggah');
 const simpanKip=docs=>q('select simpan_registrasi_lanjutan($1,$2)',[kip,{...data,berkas_registrasi:docs}]);
 await db.exec('begin');
 await q("update pmb_private.kip_periksa_berkas_pmb set status='perbaiki' where berkas_id=$1",[sesuai.berkas_id]);
 assert.equal((await review(kip)).find(r=>r.jenis==='kartu_keluarga').status,'belum_unggah');
 await assert.rejects(simpanKip([surat]),/Kartu Keluarga/);
 await db.exec('rollback');
 await assert.rejects(simpanKip([]),/Bebas Narkoba/);
 await assert.rejects(q('select aktivasi_nim_pmb($1)',[kip]),/berkas wajib/i);
 await simpanKip([surat]);
 await q('select aktivasi_nim_pmb($1)',[kip]);
 assert((await q('select diaktivasi_pada from penerbitan_nim_pmb where pendaftaran_id=$1',[kip])).rows[0].diaktivasi_pada);
 const asli=await q('select lokasi_berkas from berkas_pendaftaran where pendaftaran_id=$1',[kip]);
 assert.deepEqual(asli.rows.map(r=>r.lokasi_berkas).sort(),[fotoKip,kkKip,rapor,raporKip,desil,prestasi,ijazah,surat].map(b=>b.lokasi).sort());
 await become(admin);
 const antrean=(semua=false)=>q("select menunggu,perbaiki,sesuai from antrean_berkas_tahap3_pmb('2700003',0,$1)",[semua]).then(r=>r.rows);
 assert.deepEqual(await antrean(),[{menunggu:2,perbaiki:0,sesuai:1}]);
 await assert.rejects(periksa(tahap3.kartu_keluarga,'perbaiki','Harus ditolak',kip),/Berkas|diperiksa|verifikasi/i);
 await periksa(tahap3.pas_foto,'sesuai','',kip);
 assert.deepEqual(await antrean(),[{menunggu:1,perbaiki:0,sesuai:2}]);
 const tersisa=(await review(kip)).filter(r=>r.status==='menunggu');
 assert.deepEqual(tersisa.map(b=>b.jenis),['surat_bebas_narkoba']);
 await periksa(tersisa[0],'sesuai','',kip);
 assert.deepEqual(await antrean(),[]);
 assert.deepEqual(await antrean(true),[{menunggu:0,perbaiki:0,sesuai:3}]);
 assert.deepEqual(await berkasKip('kip_pasca_kk'),sesuai);
 console.log('PASS KIP: reuse matching documents, require separate full report, verified KK, drug-free certificate, NIM activation, isolated reviews and queue.');
}catch(e){
 console.error(e instanceof assert.AssertionError?e:{message:e.message,where:e.where,detail:e.detail});
 process.exitCode=1;
}finally{await db.close()}

