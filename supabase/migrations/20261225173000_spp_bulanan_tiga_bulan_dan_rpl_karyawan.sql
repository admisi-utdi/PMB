begin;

create or replace function public.batas_tagihan_pertama_pmb(p_konfigurasi uuid,p_diterima timestamptz,p_bulanan boolean) returns timestamptz language plpgsql stable security definer set search_path='' as $$
declare batas date;
begin
 if not coalesce(p_bulanan,false) then return p_diterima+interval '30 days'; end if;
 select selesai into batas from public.konfigurasi_pmb where id=p_konfigurasi;
 if batas is null then raise exception 'Batas pendaftaran belum ditetapkan'; end if;
 return least(p_diterima+interval '30 days',((batas+1)::timestamp at time zone 'Asia/Jakarta')-interval '1 second');
end $$;

create or replace function public.hitung_biaya_pmb(p_konfigurasi uuid,p_prodi text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare r public.pengaturan_prodi%rowtype;o public.tarif_gelombang_reguler%rowtype;
 g uuid;gel_nama text;gel_persen numeric:=0;j text;baris jsonb:='[]';jadwal jsonb:='[]';
 a record;n bigint;terbagi bigint:=0;potongan bigint:=0;bersih bigint:=0;awal bigint:=0;total bigint:=0;i int;
 sumber text:='tidak_ada';nama_potongan text:='Tanpa potongan';keterangan text:='';
begin
 select * into r from public.pengaturan_prodi where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 if not found or not exists(select 1 from public.konfigurasi_pmb where id=p_konfigurasi and (status='terbit' or public.admin_pmb())) then return null; end if;
 g:=public.gelombang_aktif_pmb(p_konfigurasi);
 if g is null and not public.admin_pmb() then return null; end if;
 if g is not null then
  select nama,potongan_ipi_persen into gel_nama,gel_persen from public.gelombang_pmb where id=g;
  select * into o from public.tarif_gelombang_reguler where gelombang_id=g and kode_prodi=p_prodi;
  if found then
   r.biaya_daftar:=coalesce(o.biaya_daftar,r.biaya_daftar);r.ipi:=coalesce(o.ipi,r.ipi);
   r.spp_tetap:=coalesce(o.spp_tetap,r.spp_tetap);r.tarif_sks:=coalesce(o.tarif_sks,r.tarif_sks);
   r.spp_bulanan:=coalesce(o.spp_bulanan,r.spp_bulanan);
  end if;
 end if;
 select jenjang into j from public.program_studi where kode=p_prodi;
 if j='S1' then
  if r.potongan_jenis='tidak_ada' then
   potongan:=least(r.ipi,round(r.ipi*coalesce(gel_persen,0)/100)::bigint);
   if potongan>0 then
    sumber:='gelombang';nama_potongan:='Potongan '||gel_nama||' ('||gel_persen||'%)';
    keterangan:='Berlaku saat formulir dikirim pada '||gel_nama;
   end if;
  else
   potongan:=least(r.ipi,case r.potongan_jenis when 'persen' then round(r.ipi*r.potongan_nilai/100)::bigint when 'nominal' then r.potongan_nilai::bigint else 0 end);
   sumber:='prodi';nama_potongan:='Potongan khusus prodi '||p_prodi;
   keterangan:=r.potongan_keterangan;
  end if;
  bersih:=r.ipi-potongan;
  for a in select value,ordinality from jsonb_array_elements(r.angsuran_ipi) with ordinality loop
   n:=case when a.ordinality=jsonb_array_length(r.angsuran_ipi) then bersih-terbagi else round(bersih*(a.value->>'persen')::numeric/100)::bigint end;
   terbagi:=terbagi+n;
   jadwal:=jadwal||jsonb_build_array(jsonb_build_object('urut',a.ordinality,'persen',(a.value->>'persen')::numeric,'semester',(a.value->>'semester')::int,'nominal',n,'pertama',('ipi_'||a.ordinality)=any(r.tagihan_pertama)));
   if (a.value->>'semester')::int=1 then baris:=baris||jsonb_build_array(jsonb_build_object('kode','ipi_'||a.ordinality,'nama','IPI angsuran '||a.ordinality||' ('||(a.value->>'persen')||'%)','nominal',n,'pertama',('ipi_'||a.ordinality)=any(r.tagihan_pertama))); end if;
  end loop;
  baris:=baris||jsonb_build_array(jsonb_build_object('kode','spp_tetap','nama','SPP tetap','nominal',r.spp_tetap,'pertama','spp_tetap'=any(r.tagihan_pertama)),jsonb_build_object('kode','spp_variabel','nama','SPP variabel: '||r.sks_semester_1||' SKS × Rp'||r.tarif_sks,'nominal',r.tarif_sks*r.sks_semester_1,'pertama','spp_variabel'=any(r.tagihan_pertama)));
 else
  for i in 1..r.bulan_semester_1 loop baris:=baris||jsonb_build_array(jsonb_build_object('kode','bulan_'||i,'nama','SPP '||(array['Agustus','September','Oktober','November','Desember','Januari','Februari','Maret','April','Mei','Juni','Juli'])[((i-1)%12)+1],'nominal',r.spp_bulanan,'pertama',i<=3)); end loop;
 end if;
 select sum((value->>'nominal')::bigint),coalesce(sum((value->>'nominal')::bigint) filter(where (value->>'pertama')::boolean),0) into total,awal from jsonb_array_elements(baris);
 return jsonb_build_object(
  'gelombang_id',g,'gelombang_nama',gel_nama,'gelombang_potongan_persen',coalesce(gel_persen,0),
  'pembayaran_bulanan',j='S2','biaya_daftar',r.biaya_daftar,'tagihan_pertama',awal,'semester_1',total,'rincian',baris,
  'jadwal_ipi',jadwal,'ipi_awal',r.ipi,'potongan_ipi',potongan,'potongan_umum_asli',potongan,
  'ipi_bersih',bersih,'potongan_sumber',sumber,'nama_potongan_umum',nama_potongan,
  'potongan_keterangan',keterangan,
  'proyeksi_studi',case when j='S2' then r.spp_bulanan*r.lama_bulan else null end
 );
end $$;

create or replace function public.hitung_paket_biaya_pmb(p_paket uuid,p_sks integer default null) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s public.paket_biaya_pmb%rowtype;k public.konfigurasi_pmb%rowtype;ipi_n bigint;anv bigint;awal bigint;baris jsonb:='[]';gel uuid;
begin
 select * into s from public.paket_biaya_pmb where id=p_paket and aktif;
 if not found then return null; end if;
 select * into k from public.konfigurasi_pmb where id=s.konfigurasi_id and (status='terbit' or public.admin_pmb());
 if not found then return null; end if;
 gel:=public.gelombang_aktif_pmb(k.id);
 if not public.petugas_pmb() and (gel is null or (s.gelombang_id is not null and s.gelombang_id<>gel)) then return null; end if;
 if s.jalur='rpl' and p_sks is not null and p_sks not between 0 and 60 then raise exception 'SKS Anvullen di luar batas'; end if;
 ipi_n:=s.ipi;anv:=s.anvullen_per_sks*coalesce(p_sks,0);
 baris:=jsonb_build_array(jsonb_build_object('kode','ipi','nama','IPI sekali bayar','nominal',ipi_n),jsonb_build_object('kode','kemahasiswaan','nama','Kemahasiswaan sekali','nominal',s.kemahasiswaan),jsonb_build_object('kode','anvullen','nama','Anvullen '||coalesce(p_sks::text,'?')||' SKS × Rp'||s.anvullen_per_sks,'nominal',case when p_sks is null and s.jalur='rpl' then null else anv end),jsonb_build_object('kode','berkala_1','nama',case when s.satuan_berkala='bulan' then 'SPP Agustus' else 'SPP per '||s.satuan_berkala end,'nominal',s.biaya_berkala));
 if s.satuan_berkala='bulan' and s.biaya_berkala>0 then
  baris:=baris||jsonb_build_array(jsonb_build_object('kode','berkala_2','nama','SPP September','nominal',s.biaya_berkala),jsonb_build_object('kode','berkala_3','nama','SPP Oktober','nominal',s.biaya_berkala));
 end if;
 awal:=ipi_n+s.kemahasiswaan+anv+s.biaya_berkala*(case when s.satuan_berkala='bulan' then 3 else 1 end);
 return jsonb_build_object('paket_id',s.id,'gelombang_id',gel,'nama_paket',s.nama,'kelompok',s.kelompok,'program',s.program,'hasil',s.hasil,'jalur',s.jalur,'kategori_rpl',s.kategori_rpl,'kelas',s.kelas,'cara_kuliah',s.cara_kuliah,'pembayar',s.pembayar,'biaya_daftar',s.biaya_daftar,'ipi_awal',ipi_n,'ipi_bersih',ipi_n,'potongan_ipi',0,'kemahasiswaan',s.kemahasiswaan,'anvullen_per_sks',s.anvullen_per_sks,'sks_anvullen',p_sks,'biaya_berkala',s.biaya_berkala,'satuan_berkala',s.satuan_berkala,'tagihan_pertama',case when p_sks is null and s.jalur='rpl' then null else awal end,'rincian',baris,'menunggu_asesmen',s.jalur='rpl' and p_sks is null,'menunggu_hasil',s.tunggu_hasil);
end $$;

create or replace function public.terbitkan_tagihan_awal_paket(p_pendaftaran uuid) returns void language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype;s public.paket_biaya_pmb%rowtype;nominal bigint;rinc jsonb;ipi_tertagih bigint;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if p.status<>'diterima' or p.paket_biaya_id is null then raise exception 'Paket belum diterima'; end if;
 select * into s from public.paket_biaya_pmb where id=p.paket_biaya_id;
 if s.tunggu_hasil and p.hasil_pembiayaan='menunggu' then return; end if;
 if s.jalur='rpl' and p.sks_anvullen is null then raise exception 'Tetapkan SKS Anvullen lebih dulu'; end if;
 select coalesce(sum(t.nominal),0) into ipi_tertagih from public.tagihan t where t.pendaftaran_id=p.id and t.jenis='ipi';
 if ipi_tertagih>0 and s.ipi>0 and ipi_tertagih<>s.ipi then raise exception 'IPI paket hasil berbeda dari tagihan awal; perlu penyesuaian Keuangan'; end if;
 nominal:=coalesce((p.rincian_biaya->>'tagihan_pertama')::bigint,0)-least(s.ipi,ipi_tertagih);
 rinc:=case when ipi_tertagih>0 then (select coalesce(jsonb_agg(value),'[]'::jsonb) from jsonb_array_elements(p.rincian_biaya->'rincian') where value->>'kode'<>'ipi') else p.rincian_biaya->'rincian' end;
 if s.biaya_daftar>0 then insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(p.id,'pendaftaran',s.biaya_daftar,now()+interval '7 days',jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',s.biaya_daftar)),s.pembayar) on conflict(pendaftaran_id,jenis,urutan) do nothing; end if;
 if nominal>0 then insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(p.id,'kuliah_pertama',nominal,public.batas_tagihan_pertama_pmb(p.konfigurasi_id,coalesce(p.diterima_pada,now()),s.satuan_berkala='bulan'),rinc,s.pembayar) on conflict(pendaftaran_id,jenis,urutan) do nothing; end if;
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
 select greatest(coalesce(max(urutan),1),case when s.satuan_berkala='bulan' then 3 else 1 end)+1 into urut from public.tagihan where pendaftaran_id=p.id and jenis='berkala';
 tempo:=case when s.satuan_berkala='bulan' then (make_timestamptz(extract(year from k.selesai)::int,8,1,0,0,0,'Asia/Jakarta')+make_interval(months=>urut)) - interval '1 second' else p.diterima_pada+case s.satuan_berkala when 'semester' then make_interval(months=>6*(urut-1)) else make_interval(years=>urut-1) end+interval '30 days' end;
 if tempo>now()+interval '35 days' then raise exception 'Periode tagihan berikutnya belum mendekati jatuh tempo'; end if;
 insert into public.tagihan(pendaftaran_id,jenis,urutan,nominal,jatuh_tempo,rincian,pembayar)
 values(p.id,'berkala',urut,s.biaya_berkala,tempo,jsonb_build_array(jsonb_build_object('kode','berkala_'||urut,'nama',case when s.satuan_berkala='bulan' then 'SPP '||(array['Agustus','September','Oktober','November','Desember','Januari','Februari','Maret','April','Mei','Juni','Juli'])[((urut-1)%12)+1] else 'SPP periode '||urut end,'nominal',s.biaya_berkala)),s.pembayar) returning id into v;
 return v;
end $$;

create or replace function public.proses_pendaftaran(p_id uuid,p_status text,p_catatan text) returns void language plpgsql security definer set search_path='' as $$
declare r public.pendaftaran%rowtype;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 select * into r from public.pendaftaran where id=p_id for update;
 if not found or r.status in ('diterima','ditolak') or p_status not in ('diperiksa','diterima','ditolak') then raise exception 'Perubahan status tidak valid'; end if;
 if p_status='diterima' and r.paket_biaya_id is null and coalesce(jsonb_array_length(r.rincian_biaya->'jadwal_ipi'),0)>0 and r.seleksi_terverifikasi is null then raise exception 'Verifikasi dasar potongan SPA sebelum menerima pendaftar'; end if;
 if p_status='diterima' and r.paket_biaya_id is not null and (r.rincian_biaya->>'menunggu_asesmen')::boolean then raise exception 'Tetapkan SKS Anvullen sebelum menerima pendaftar'; end if;
 update public.pendaftaran set status=p_status,diterima_pada=case when p_status='diterima' then now() end where id=p_id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p_id,p_status,coalesce(p_catatan,''),auth.uid());
 if p_status='diterima' then
  if r.paket_biaya_id is null then insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo) values(p_id,'kuliah_pertama',(r.rincian_biaya->>'tagihan_pertama')::bigint,public.batas_tagihan_pertama_pmb(r.konfigurasi_id,now(),(r.rincian_biaya->>'pembayaran_bulanan')::boolean));
  else perform public.terbitkan_tagihan_awal_paket(p_id); end if;
 end if;
end $$;

create or replace function public.simpan_paket_biaya_pmb(p_data jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;k uuid;g uuid;prodi text;kel text;ipi_n bigint;jal text;kat text;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 k:=(p_data->>'konfigurasi_id')::uuid;g:=nullif(p_data->>'gelombang_id','')::uuid;prodi:=p_data->>'kode_prodi';kel:=p_data->>'kelompok';jal:=p_data->>'jalur';kat:=nullif(p_data->>'kategori_rpl','');ipi_n:=(p_data->>'ipi')::bigint;
 if not exists(select 1 from public.konfigurasi_pmb where id=k and status='rancangan') then raise exception 'Paket hanya diubah pada rancangan'; end if;
 if g is not null and not exists(select 1 from public.gelombang_pmb where id=g and konfigurasi_id=k) then raise exception 'Gelombang paket tidak cocok'; end if;
 if kel='rpl' and (jal<>'rpl' or ipi_n<>0 or kat is null) then raise exception 'RPL harus tanpa IPI dan memilih kategori'; end if;
 if p_data->>'kelas'='karyawan' and prodi not in ('IF','SI') then raise exception 'Kelas Karyawan hanya untuk Informatika dan Sistem Informasi'; end if;
 if kel='karyawan' and (jal<>'non_rpl' or prodi not in ('IF','SI') or p_data->>'kelas'<>'karyawan') then raise exception 'Karyawan hanya untuk IF/SI Non-RPL'; end if;
 if (p_data->>'tunggu_hasil')::boolean and (p_data->>'ipi_saat_daftar')::boolean then raise exception 'IPI tidak ditagih sebelum hasil program ditetapkan'; end if;
 v:=nullif(p_data->>'id','')::uuid;
 if v is null then
  insert into public.paket_biaya_pmb(konfigurasi_id,gelombang_id,kode_prodi,nama,kelompok,program,hasil,jalur,kategori_rpl,kelas,cara_kuliah,sumber_pembiayaan,pembayar,biaya_daftar,ipi,kemahasiswaan,anvullen_per_sks,biaya_berkala,satuan_berkala,ipi_saat_daftar,tunggu_hasil,syarat,aktif)
  values(k,g,prodi,trim(p_data->>'nama'),kel,coalesce(p_data->>'program',''),p_data->>'hasil',jal,kat,p_data->>'kelas',p_data->>'cara_kuliah',p_data->>'sumber_pembiayaan',p_data->>'pembayar',(p_data->>'biaya_daftar')::bigint,ipi_n,(p_data->>'kemahasiswaan')::bigint,(p_data->>'anvullen_per_sks')::bigint,(p_data->>'biaya_berkala')::bigint,p_data->>'satuan_berkala',(p_data->>'ipi_saat_daftar')::boolean,(p_data->>'tunggu_hasil')::boolean,coalesce(p_data->>'syarat',''),(p_data->>'aktif')::boolean) returning id into v;
 else
  update public.paket_biaya_pmb set gelombang_id=g,nama=trim(p_data->>'nama'),program=coalesce(p_data->>'program',''),hasil=p_data->>'hasil',cara_kuliah=p_data->>'cara_kuliah',sumber_pembiayaan=p_data->>'sumber_pembiayaan',pembayar=p_data->>'pembayar',biaya_daftar=(p_data->>'biaya_daftar')::bigint,ipi=ipi_n,kemahasiswaan=(p_data->>'kemahasiswaan')::bigint,anvullen_per_sks=(p_data->>'anvullen_per_sks')::bigint,biaya_berkala=(p_data->>'biaya_berkala')::bigint,satuan_berkala=p_data->>'satuan_berkala',ipi_saat_daftar=(p_data->>'ipi_saat_daftar')::boolean,tunggu_hasil=(p_data->>'tunggu_hasil')::boolean,syarat=coalesce(p_data->>'syarat',''),aktif=(p_data->>'aktif')::boolean
  where id=v and konfigurasi_id=k and kode_prodi=prodi and kelompok=kel and jalur=jal and kategori_rpl is not distinct from kat and kelas=p_data->>'kelas';
  if not found then raise exception 'Paket tidak ditemukan atau jenisnya berubah'; end if;
 end if;
 return v;
end $$;

commit;
