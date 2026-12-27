-- S1 RPL wajib kelas Karyawan; S2 tidak menampilkan kelas.
-- Jumlah SPP bulanan pada tagihan awal mengikuti versi paket yang dipilih.
begin;
alter table public.paket_biaya_pmb
 add column bulan_awal integer not null default 3 check (bulan_awal between 1 and 12);

-- Hanya paket periode yang sedang digunakan yang dinormalkan; versi lama tetap arsip.
-- Pendaftaran yang sudah ada menyimpan rincian biaya tersendiri.
update public.paket_biaya_pmb p
set kelas='karyawan'
from public.program_studi ps, public.konfigurasi_pmb k
where ps.kode=p.kode_prodi and k.id=p.konfigurasi_id
  and k.status in ('terbit','rancangan') and ps.jenjang='S1'
  and p.jalur='rpl' and p.kelas<>'karyawan' and p.satuan_berkala='bulan';

create or replace function public.hitung_paket_biaya_pmb(p_paket uuid,p_sks integer default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s public.paket_biaya_pmb%rowtype;k public.konfigurasi_pmb%rowtype;ipi_n bigint;anv bigint;awal bigint;baris jsonb:='[]';gel uuid;v_bulan integer;
begin
 select * into s from public.paket_biaya_pmb where id=p_paket and aktif;
 if not found then return null; end if;
 select * into k from public.konfigurasi_pmb where id=s.konfigurasi_id and (status='terbit' or public.admin_pmb());
 if not found then return null; end if;
 if exists(select 1 from public.program_studi ps where ps.kode=s.kode_prodi and ps.jenjang='S1')
    and s.jalur='rpl' and (s.kelas<>'karyawan' or s.satuan_berkala<>'bulan') then return null; end if;
 if s.kelas='karyawan' and (s.ipi<>0 or s.satuan_berkala<>'bulan') then return null; end if;
 if exists(select 1 from public.program_studi ps where ps.kode=s.kode_prodi and ps.jenjang='S2')
    and (s.ipi<>0 or s.satuan_berkala<>'bulan') then return null; end if;
 gel:=public.gelombang_aktif_pmb(k.id);
 if not public.petugas_pmb() and (gel is null or (s.gelombang_id is not null and s.gelombang_id<>gel)) then return null; end if;
 if s.jalur='rpl' and p_sks is not null and p_sks not between 0 and 60 then raise exception 'SKS Anvullen di luar batas'; end if;
 ipi_n:=s.ipi;anv:=s.anvullen_per_sks*coalesce(p_sks,0);
 baris:=jsonb_build_array(jsonb_build_object('kode','ipi','nama','IPI sekali bayar','nominal',ipi_n),jsonb_build_object('kode','kemahasiswaan','nama','Kemahasiswaan sekali','nominal',s.kemahasiswaan),jsonb_build_object('kode','anvullen','nama','Anvullen '||coalesce(p_sks::text,'?')||' SKS × Rp'||s.anvullen_per_sks,'nominal',case when p_sks is null and s.jalur='rpl' then null else anv end),jsonb_build_object('kode','berkala_1','nama',case when s.satuan_berkala='bulan' then 'SPP Agustus' else 'SPP per '||s.satuan_berkala end,'nominal',s.biaya_berkala));
 if s.satuan_berkala='bulan' and s.biaya_berkala>0 then
  for v_bulan in 2..s.bulan_awal loop
   baris:=baris||jsonb_build_array(jsonb_build_object('kode','berkala_'||v_bulan,'nama','SPP '||(array['Agustus','September','Oktober','November','Desember','Januari','Februari','Maret','April','Mei','Juni','Juli'])[((v_bulan-1)%12)+1],'nominal',s.biaya_berkala));
  end loop;
 end if;
 awal:=ipi_n+s.kemahasiswaan+anv+s.biaya_berkala*(case when s.satuan_berkala='bulan' then s.bulan_awal else 1 end);
 return jsonb_build_object('paket_id',s.id,'gelombang_id',gel,'nama_paket',s.nama,'kelompok',s.kelompok,'program',s.program,'hasil',s.hasil,'jalur',s.jalur,'kategori_rpl',s.kategori_rpl,'kelas',s.kelas,'cara_kuliah',s.cara_kuliah,'pembayar',s.pembayar,'biaya_daftar',s.biaya_daftar,'ipi_awal',ipi_n,'ipi_bersih',ipi_n,'potongan_ipi',0,'kemahasiswaan',s.kemahasiswaan,'anvullen_per_sks',s.anvullen_per_sks,'sks_anvullen',p_sks,'biaya_berkala',s.biaya_berkala,'satuan_berkala',s.satuan_berkala,'bulan_awal',s.bulan_awal,'tagihan_pertama',case when p_sks is null and s.jalur='rpl' then null else awal end,'rincian',baris,'menunggu_asesmen',s.jalur='rpl' and p_sks is null,'menunggu_hasil',s.tunggu_hasil);
end $$;

create or replace function public.simpan_paket_biaya_pmb(p_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;k uuid;g uuid;prodi text;kel text;ipi_n bigint;jal text;kat text;v_jenjang text;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 k:=(p_data->>'konfigurasi_id')::uuid;g:=nullif(p_data->>'gelombang_id','')::uuid;prodi:=p_data->>'kode_prodi';kel:=p_data->>'kelompok';jal:=p_data->>'jalur';kat:=nullif(p_data->>'kategori_rpl','');ipi_n:=(p_data->>'ipi')::bigint;
 if not exists(select 1 from public.konfigurasi_pmb where id=k and status='rancangan') then raise exception 'Paket hanya diubah pada rancangan'; end if;
 if g is not null and not exists(select 1 from public.gelombang_pmb where id=g and konfigurasi_id=k) then raise exception 'Gelombang paket tidak cocok'; end if;
 select ps.jenjang into v_jenjang from public.program_studi ps where ps.kode=prodi;
 if v_jenjang is null then raise exception 'Program studi tidak dikenal'; end if;
 if kel='rpl' and (jal<>'rpl' or ipi_n<>0 or kat is null) then raise exception 'RPL harus tanpa IPI dan memilih asal pendidikan'; end if;
 if v_jenjang='S1' and jal='rpl' and p_data->>'kelas'<>'karyawan' then raise exception 'RPL S1 wajib kelas Karyawan'; end if;
 if v_jenjang='S2' and p_data->>'kelas'<>'reguler' then raise exception 'S2 tidak menggunakan pilihan kelas'; end if;
 if p_data->>'kelas'='karyawan' and jal='non_rpl' and prodi not in ('IF','SI') then raise exception 'Kelas Karyawan Non-RPL hanya untuk Informatika dan Sistem Informasi'; end if;
 if kel='karyawan' and (jal<>'non_rpl' or prodi not in ('IF','SI') or p_data->>'kelas'<>'karyawan') then raise exception 'Paket Karyawan hanya untuk IF/SI Non-RPL'; end if;
 if (p_data->>'kelas'='karyawan' or v_jenjang='S2') and ipi_n<>0 then raise exception 'SPP bulanan tidak memakai IPI'; end if;
 if (p_data->>'kelas'='karyawan' or v_jenjang='S2') and p_data->>'satuan_berkala'<>'bulan' then raise exception 'Kelas Karyawan dan S2 memakai SPP bulanan'; end if;
 if (p_data->>'tunggu_hasil')::boolean and (p_data->>'ipi_saat_daftar')::boolean then raise exception 'IPI tidak ditagih sebelum hasil program ditetapkan'; end if;
 v:=nullif(p_data->>'id','')::uuid;
 if v is null then
  insert into public.paket_biaya_pmb(konfigurasi_id,gelombang_id,kode_prodi,nama,kelompok,program,hasil,jalur,kategori_rpl,kelas,cara_kuliah,sumber_pembiayaan,pembayar,biaya_daftar,ipi,kemahasiswaan,anvullen_per_sks,biaya_berkala,satuan_berkala,bulan_awal,ipi_saat_daftar,tunggu_hasil,syarat,aktif)
  values(k,g,prodi,trim(p_data->>'nama'),kel,coalesce(p_data->>'program',''),p_data->>'hasil',jal,kat,p_data->>'kelas',p_data->>'cara_kuliah',p_data->>'sumber_pembiayaan',p_data->>'pembayar',(p_data->>'biaya_daftar')::bigint,ipi_n,(p_data->>'kemahasiswaan')::bigint,(p_data->>'anvullen_per_sks')::bigint,(p_data->>'biaya_berkala')::bigint,p_data->>'satuan_berkala',coalesce((p_data->>'bulan_awal')::integer,3),(p_data->>'ipi_saat_daftar')::boolean,(p_data->>'tunggu_hasil')::boolean,coalesce(p_data->>'syarat',''),(p_data->>'aktif')::boolean) returning id into v;
 else
  update public.paket_biaya_pmb set gelombang_id=g,nama=trim(p_data->>'nama'),program=coalesce(p_data->>'program',''),hasil=p_data->>'hasil',kelas=p_data->>'kelas',cara_kuliah=p_data->>'cara_kuliah',sumber_pembiayaan=p_data->>'sumber_pembiayaan',pembayar=p_data->>'pembayar',biaya_daftar=(p_data->>'biaya_daftar')::bigint,ipi=ipi_n,kemahasiswaan=(p_data->>'kemahasiswaan')::bigint,anvullen_per_sks=(p_data->>'anvullen_per_sks')::bigint,biaya_berkala=(p_data->>'biaya_berkala')::bigint,satuan_berkala=p_data->>'satuan_berkala',bulan_awal=coalesce((p_data->>'bulan_awal')::integer,3),ipi_saat_daftar=(p_data->>'ipi_saat_daftar')::boolean,tunggu_hasil=(p_data->>'tunggu_hasil')::boolean,syarat=coalesce(p_data->>'syarat',''),aktif=(p_data->>'aktif')::boolean
  where id=v and konfigurasi_id=k and kode_prodi=prodi and kelompok=kel and jalur=jal and kategori_rpl is not distinct from kat;
  if not found then raise exception 'Paket tidak ditemukan atau jenisnya berubah'; end if;
 end if;
 return v;
end $$;

create or replace function public.terbitkan_tagihan_berkala_paket(p_pendaftaran uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype;s public.paket_biaya_pmb%rowtype;k public.konfigurasi_pmb%rowtype;urut int;v uuid;tempo timestamptz;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if not found or p.status<>'diterima' or p.paket_biaya_id is null then raise exception 'Pendaftaran belum diterima'; end if;
 select * into s from public.paket_biaya_pmb where id=p.paket_biaya_id;
 if p.hasil_pembiayaan='menunggu' or s.biaya_berkala=0 then raise exception 'Belum ada tagihan berkala untuk paket ini'; end if;
 if not exists(select 1 from public.tagihan where pendaftaran_id=p.id and jenis='kuliah_pertama') then raise exception 'Terbitkan tagihan pertama dahulu'; end if;
 select * into k from public.konfigurasi_pmb where id=p.konfigurasi_id;
 select greatest(coalesce(max(urutan),1),case when s.satuan_berkala='bulan' then coalesce((p.rincian_biaya->>'bulan_awal')::integer,s.bulan_awal) else 1 end)+1 into urut from public.tagihan where pendaftaran_id=p.id and jenis='berkala';
 tempo:=case when s.satuan_berkala='bulan' then (make_timestamptz(extract(year from k.selesai)::int,8,1,0,0,0,'Asia/Jakarta')+make_interval(months=>urut)) - interval '1 second' else p.diterima_pada+case s.satuan_berkala when 'semester' then make_interval(months=>6*(urut-1)) else make_interval(years=>urut-1) end+interval '30 days' end;
 if tempo>now()+interval '35 days' then raise exception 'Periode tagihan berikutnya belum mendekati jatuh tempo'; end if;
 insert into public.tagihan(pendaftaran_id,jenis,urutan,nominal,jatuh_tempo,rincian,pembayar)
 values(p.id,'berkala',urut,s.biaya_berkala,tempo,jsonb_build_array(jsonb_build_object('kode','berkala_'||urut,'nama',case when s.satuan_berkala='bulan' then 'SPP '||(array['Agustus','September','Oktober','November','Desember','Januari','Februari','Maret','April','Mei','Juni','Juli'])[((urut-1)%12)+1] else 'SPP periode '||urut end,'nominal',s.biaya_berkala)),s.pembayar) returning id into v;
 return v;
end $$;

create or replace function public.salin_gelombang_paket() returns trigger language plpgsql security definer set search_path='' as $$
declare sumber uuid;
begin
 select id into sumber from public.konfigurasi_pmb where status='terbit' order by terbit_pada desc limit 1;
 if sumber is not null then
  insert into public.gelombang_pmb(konfigurasi_id,nama,mulai,selesai,aktif,potongan_ipi_persen) select new.id,nama,mulai,selesai,aktif,potongan_ipi_persen from public.gelombang_pmb where konfigurasi_id=sumber;
  insert into public.tarif_gelombang_reguler(gelombang_id,kode_prodi,biaya_daftar,ipi,spp_tetap,tarif_sks,spp_bulanan)
  select ng.id,t.kode_prodi,t.biaya_daftar,t.ipi,t.spp_tetap,t.tarif_sks,t.spp_bulanan from public.tarif_gelombang_reguler t join public.gelombang_pmb og on og.id=t.gelombang_id join public.gelombang_pmb ng on ng.konfigurasi_id=new.id and ng.nama=og.nama where og.konfigurasi_id=sumber;
  insert into public.paket_biaya_pmb(konfigurasi_id,gelombang_id,kode_prodi,nama,kelompok,program,hasil,jalur,kategori_rpl,kelas,cara_kuliah,sumber_pembiayaan,pembayar,biaya_daftar,ipi,kemahasiswaan,anvullen_per_sks,biaya_berkala,satuan_berkala,bulan_awal,ipi_saat_daftar,tunggu_hasil,syarat,aktif)
  select new.id,(select ng.id from public.gelombang_pmb ng join public.gelombang_pmb og on og.nama=ng.nama and og.konfigurasi_id=sumber where og.id=p.gelombang_id and ng.konfigurasi_id=new.id limit 1),p.kode_prodi,p.nama,p.kelompok,p.program,p.hasil,p.jalur,p.kategori_rpl,case when ps.jenjang='S1' and p.jalur='rpl' and p.satuan_berkala='bulan' then 'karyawan' when ps.jenjang='S2' then 'reguler' else p.kelas end,p.cara_kuliah,p.sumber_pembiayaan,p.pembayar,p.biaya_daftar,p.ipi,p.kemahasiswaan,p.anvullen_per_sks,p.biaya_berkala,p.satuan_berkala,p.bulan_awal,p.ipi_saat_daftar,p.tunggu_hasil,p.syarat,p.aktif from public.paket_biaya_pmb p join public.program_studi ps on ps.kode=p.kode_prodi where p.konfigurasi_id=sumber;
 end if;
 return new;
end $$;

commit;
