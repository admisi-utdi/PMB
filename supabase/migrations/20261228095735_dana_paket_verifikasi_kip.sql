alter table public.pengaturan_prodi add column kemahasiswaan bigint not null default 0 check (kemahasiswaan >= 0);

CREATE OR REPLACE FUNCTION public.buat_rancangan_pmb_sebelum_ta(p_nama text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid;s uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 if length(trim(p_nama))<3 then raise exception 'Isi nama periode'; end if;
 insert into public.konfigurasi_pmb(nama) values(trim(p_nama)) returning id into v;
 select id into s from public.konfigurasi_pmb where status='terbit' order by terbit_pada desc limit 1;
 if s is null then
 insert into public.pengaturan_prodi(konfigurasi_id,kode_prodi,ipi,spp_tetap,tarif_sks,sks_semester_1,spp_bulanan,tagihan_pertama,angsuran_ipi)
 select v,kode,case when jenjang='S2' then 0 when kode='MR' then 10000000 else 15000000 end,case when jenjang='S1' then 2000000 else 0 end,case when jenjang='S1' then 200000 else 0 end,case when jenjang='S1' then 18 else 0 end,case when jenjang='S2' then 2000000 else 0 end,case when jenjang='S2' then array['bulan_1'] else array['ipi_1','spp_tetap'] end,case when jenjang='S2' then '[]'::jsonb else '[{"persen":25,"semester":1},{"persen":25,"semester":1},{"persen":25,"semester":2},{"persen":25,"semester":2}]'::jsonb end from public.program_studi;
 else
 insert into public.pengaturan_prodi select v,kode_prodi,dibuka,seleksi,cara_kuliah,biaya_daftar,ipi,spp_tetap,tarif_sks,sks_semester_1,spp_bulanan,bulan_semester_1,lama_bulan,angsuran_ipi,tagihan_pertama,syarat,potongan_jenis,potongan_nilai,potongan_keterangan,kemahasiswaan from public.pengaturan_prodi where konfigurasi_id=s;
 update public.konfigurasi_pmb k set mulai=o.mulai,selesai=o.selesai,judul=o.judul,deskripsi=o.deskripsi,syarat=o.syarat,beasiswa=o.beasiswa,setelah_daftar=o.setelah_daftar from public.konfigurasi_pmb o where k.id=v and o.id=s;
 end if;
 return v;
end $function$;

CREATE OR REPLACE FUNCTION public.simpan_rancangan_pmb(p_id uuid, p_konfigurasi jsonb, p_prodi jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_tahun integer;v_semester text;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 v_tahun:=nullif(p_konfigurasi->>'tahun_akademik_mulai','')::integer;
 v_semester:=p_konfigurasi->>'semester_masuk';
 if v_tahun is null or v_tahun not between 2000 and 2099 or v_semester is null or v_semester not in ('ganjil','genap') then
  raise exception 'Tahun akademik atau semester masuk tidak valid'; end if;
 perform public.simpan_rancangan_pmb_sebelum_ta(p_id,p_konfigurasi,p_prodi);
 update public.pengaturan_prodi r set kemahasiswaan=(j->>'kemahasiswaan')::bigint
 from jsonb_array_elements(p_prodi) j where r.konfigurasi_id=p_id and r.kode_prodi=j->>'kode_prodi' and j ? 'kemahasiswaan';
 update public.konfigurasi_pmb set tahun_akademik_mulai=v_tahun,semester_masuk=v_semester where id=p_id;
end $function$;

CREATE OR REPLACE FUNCTION pmb_private.hitung_biaya_gelombang(p_konfigurasi uuid, p_prodi text,p_gelombang uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.pengaturan_prodi%rowtype;o public.tarif_gelombang_reguler%rowtype;
 g uuid;gel_nama text;gel_persen numeric:=0;j text;baris jsonb:='[]';jadwal jsonb:='[]';
 a record;n bigint;terbagi bigint:=0;potongan bigint:=0;bersih bigint:=0;awal bigint:=0;total bigint:=0;i int;
 sumber text:='tidak_ada';nama_potongan text:='Tanpa potongan';keterangan text:='';
begin
 select * into r from public.pengaturan_prodi where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 if not found or not exists(select 1 from public.konfigurasi_pmb where id=p_konfigurasi and (status='terbit' or public.admin_pmb())) then return null; end if;
 g:=p_gelombang;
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
 if r.kemahasiswaan>0 then
  baris:=baris||jsonb_build_array(jsonb_build_object('kode','kemahasiswaan','nama','Dana kemahasiswaan','nominal',r.kemahasiswaan,'pertama',j='S2' or bersih=0 or 'ipi_1'=any(r.tagihan_pertama)));
 end if;
 select sum((value->>'nominal')::bigint),coalesce(sum((value->>'nominal')::bigint) filter(where (value->>'pertama')::boolean),0) into total,awal from jsonb_array_elements(baris);
 return jsonb_build_object(
  'kemahasiswaan',r.kemahasiswaan,'gelombang_id',g,'gelombang_nama',gel_nama,'gelombang_potongan_persen',coalesce(gel_persen,0),
  'pembayaran_bulanan',j='S2','biaya_daftar',r.biaya_daftar,'tagihan_pertama',awal,'semester_1',total,'rincian',baris,
  'jadwal_ipi',jadwal,'ipi_awal',r.ipi,'potongan_ipi',potongan,'potongan_umum_asli',potongan,
  'ipi_bersih',bersih,'potongan_sumber',sumber,'nama_potongan_umum',nama_potongan,
  'potongan_keterangan',keterangan,
  'proyeksi_studi',case when j='S2' then r.spp_bulanan*r.lama_bulan else null end
 );
end $function$;

revoke all on function pmb_private.hitung_biaya_gelombang(uuid,text,uuid) from public, anon, authenticated;

create or replace function public.hitung_biaya_pmb(p_konfigurasi uuid,p_prodi text) returns jsonb language sql stable security definer set search_path='' as $$
 select pmb_private.hitung_biaya_gelombang(p_konfigurasi,p_prodi,public.gelombang_aktif_pmb(p_konfigurasi))
$$;

CREATE OR REPLACE FUNCTION public.hitung_biaya_s2(p_konfigurasi uuid, p_prodi text, p_cara_bayar text, p_kategori text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_dasar jsonb; v_aturan public.aturan_biaya_s2%rowtype; v_prodi public.pengaturan_prodi%rowtype;
 v_total bigint;v_potongan bigint;v_potongan_alumni bigint;v_potongan_terbaik bigint;v_potongan_lunas bigint;v_bersih bigint;v_bulanan bigint;v_nominal bigint;v_awal bigint:=0;v_semester bigint:=0;
 v_jadwal jsonb:='[]';v_rincian jsonb:='[]';v_i integer;v_bulan text;v_nama text;
begin
 if p_cara_bayar not in ('bulanan','semesteran','lunas') or p_kategori not in ('umum','alumni','alumni_terbaik') then raise exception 'Pilihan biaya S2 tidak valid'; end if;
 if not exists(select 1 from public.program_studi where kode=p_prodi and jenjang='S2') then raise exception 'Aturan ini hanya untuk S2'; end if;
 v_dasar:=public.hitung_biaya_pmb(p_konfigurasi,p_prodi);
 if v_dasar is null then return null; end if;
 select * into v_prodi from public.pengaturan_prodi where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 select * into v_aturan from public.aturan_biaya_s2 where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 if not found then raise exception 'Aturan biaya S2 belum tersedia'; end if;
 if v_prodi.lama_bulan < v_aturan.bulan_awal or v_prodi.bulan_semester_1>v_prodi.lama_bulan then raise exception 'Jumlah bulan S2 tidak sesuai'; end if;
 v_total:=(v_dasar->>'proyeksi_studi')::bigint;
 v_potongan_alumni:=case when p_kategori='alumni' or
  (p_kategori='alumni_terbaik' and v_aturan.potongan_terbaik_gabung_alumni)
  then least(v_total,v_aturan.potongan_alumni) else 0 end;
 v_potongan_terbaik:=case when p_kategori='alumni_terbaik'
  then round((v_total-v_potongan_alumni)*v_aturan.potongan_terbaik_persen/100)::bigint else 0 end;
 v_potongan_lunas:=case when p_cara_bayar='lunas' and (
  p_kategori='umum' or
  (p_kategori='alumni' and v_aturan.potongan_lunas_gabung_alumni) or
  (p_kategori='alumni_terbaik' and v_aturan.potongan_lunas_gabung_terbaik and
   (not v_aturan.potongan_terbaik_gabung_alumni or v_aturan.potongan_lunas_gabung_alumni))
 ) then least(greatest(0,v_total-v_potongan_alumni-v_potongan_terbaik),v_aturan.potongan_lunas) else 0 end;
 v_potongan:=v_potongan_alumni+v_potongan_terbaik+v_potongan_lunas;
 v_nama:=case p_kategori when 'alumni' then 'Alumni UTDI' when 'alumni_terbaik' then 'Alumni UTDI · lulusan terbaik' else 'Tanpa potongan' end;
 v_bersih:=v_total-v_potongan;v_bulanan:=floor(v_bersih::numeric/v_prodi.lama_bulan)::bigint;
 for v_i in 1..v_prodi.lama_bulan loop
  v_nominal:=case when v_i=v_prodi.lama_bulan then v_bersih-v_bulanan*(v_prodi.lama_bulan-1) else v_bulanan end;
  v_bulan:=(array['Agustus','September','Oktober','November','Desember','Januari','Februari','Maret','April','Mei','Juni','Juli'])[((v_i-1)%12)+1];
  v_jadwal:=v_jadwal||jsonb_build_array(jsonb_build_object('bulan_ke',v_i,'nama','SPP '||v_bulan,'nominal',v_nominal,'pertama',(p_cara_bayar='bulanan' and v_i<=v_aturan.bulan_awal) or (p_cara_bayar='semesteran' and v_i<=v_prodi.bulan_semester_1)));
  if v_i<=v_prodi.bulan_semester_1 then
   v_semester:=v_semester+v_nominal;
   if p_cara_bayar='bulanan' then v_rincian:=v_rincian||jsonb_build_array(jsonb_build_object('kode','bulan_'||v_i,'nama','SPP '||v_bulan,'nominal',v_nominal,'pertama',v_i<=v_aturan.bulan_awal)); end if;
  end if;
  if (p_cara_bayar='bulanan' and v_i<=v_aturan.bulan_awal) or (p_cara_bayar='semesteran' and v_i<=v_prodi.bulan_semester_1) then v_awal:=v_awal+v_nominal; end if;
 end loop;
 if p_cara_bayar='semesteran' then
  v_rincian:=jsonb_build_array(jsonb_build_object('kode','s2_semester_1','nama','SPP semester 1 · '||v_prodi.bulan_semester_1||' bulan','nominal',v_awal,'pertama',true));
 end if;
 if p_cara_bayar='lunas' then
  v_awal:=v_bersih;
  v_rincian:=jsonb_build_array(jsonb_build_object('kode','s2_lunas','nama','Biaya kuliah '||v_prodi.lama_bulan||' bulan · lunas','nominal',v_bersih,'pertama',true));
 end if;
 if coalesce((v_dasar->>'kemahasiswaan')::bigint,0)>0 then
  v_awal:=v_awal+(v_dasar->>'kemahasiswaan')::bigint;
  v_semester:=v_semester+(v_dasar->>'kemahasiswaan')::bigint;
  v_rincian:=v_rincian||jsonb_build_array(jsonb_build_object('kode','kemahasiswaan','nama','Dana kemahasiswaan','nominal',(v_dasar->>'kemahasiswaan')::bigint,'pertama',true));
 end if;
 return v_dasar||jsonb_build_object('skema_s2',true,'cara_bayar_s2',p_cara_bayar,'kategori_s2',p_kategori,
  'nama_potongan_s2',v_nama,'potongan_alumni_s2',v_potongan_alumni,'potongan_terbaik_s2',v_potongan_terbaik,'potongan_lunas_s2',v_potongan_lunas,'potongan_lunas_gabung_alumni_s2',v_aturan.potongan_lunas_gabung_alumni,'potongan_terbaik_gabung_alumni_s2',v_aturan.potongan_terbaik_gabung_alumni,'potongan_lunas_gabung_terbaik_s2',v_aturan.potongan_lunas_gabung_terbaik,'total_sebelum_potongan_s2',v_total,'potongan_s2',v_potongan,
  'total_setelah_potongan_s2',v_bersih,'bulanan_s2',v_bulanan,'bulan_awal_s2',v_aturan.bulan_awal,
  'lama_bulan',v_prodi.lama_bulan,'jadwal_s2',v_jadwal,'tagihan_pertama',v_awal,
  'semester_1',v_semester,'proyeksi_studi',v_bersih+coalesce((v_dasar->>'kemahasiswaan')::bigint,0),'rincian',v_rincian,
  'pembayaran_bulanan',p_cara_bayar='bulanan');
end $function$;

CREATE OR REPLACE FUNCTION public.hitung_biaya_s2_dari_snapshot(p_pendaftaran uuid, p_cara text, p_kategori text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_p public.pendaftaran%rowtype;v_a public.aturan_biaya_s2%rowtype;v_dasar jsonb;
 v_total bigint;v_potongan bigint;v_potongan_alumni bigint;v_potongan_terbaik bigint;v_potongan_lunas bigint;v_bersih bigint;v_bulanan bigint;v_nominal bigint;
 v_awal bigint:=0;v_semester bigint:=0;v_lama integer;v_bulan_semester integer;v_i integer;
 v_jadwal jsonb:='[]';v_rincian jsonb:='[]';v_nama text;v_bulan text;
begin
 if p_cara not in ('bulanan','semesteran','lunas') or p_kategori not in ('umum','alumni','alumni_terbaik') then raise exception 'Pilihan S2 tidak valid'; end if;
 select * into v_p from public.pendaftaran where id=p_pendaftaran;
 if not found or v_p.cara_bayar_s2 is null or v_p.paket_biaya_id is not null then raise exception 'Pendaftaran S2 tidak ditemukan'; end if;
 select * into v_a from public.aturan_biaya_s2 where konfigurasi_id=v_p.konfigurasi_id and kode_prodi=v_p.kode_prodi;
 if not found then raise exception 'Aturan S2 pada versi pendaftaran tidak ada'; end if;
 select bulan_semester_1 into v_bulan_semester from public.pengaturan_prodi where konfigurasi_id=v_p.konfigurasi_id and kode_prodi=v_p.kode_prodi;
 v_dasar:=v_p.rincian_biaya;
 v_total:=(v_dasar->>'total_sebelum_potongan_s2')::bigint;
 v_lama:=(v_dasar->>'lama_bulan')::integer;
 if v_total is null or v_lama is null or v_lama<1 or v_bulan_semester is null then raise exception 'Snapshot tarif S2 tidak lengkap'; end if;
 v_potongan_alumni:=case when p_kategori='alumni' or
  (p_kategori='alumni_terbaik' and v_a.potongan_terbaik_gabung_alumni)
  then least(v_total,v_a.potongan_alumni) else 0 end;
 v_potongan_terbaik:=case when p_kategori='alumni_terbaik'
  then round((v_total-v_potongan_alumni)*v_a.potongan_terbaik_persen/100)::bigint else 0 end;
 v_potongan_lunas:=case when p_cara='lunas' and (
  p_kategori='umum' or
  (p_kategori='alumni' and v_a.potongan_lunas_gabung_alumni) or
  (p_kategori='alumni_terbaik' and v_a.potongan_lunas_gabung_terbaik and
   (not v_a.potongan_terbaik_gabung_alumni or v_a.potongan_lunas_gabung_alumni))
 ) then least(greatest(0,v_total-v_potongan_alumni-v_potongan_terbaik),v_a.potongan_lunas) else 0 end;
 v_potongan:=v_potongan_alumni+v_potongan_terbaik+v_potongan_lunas;
 v_nama:=case p_kategori when 'alumni' then 'Alumni UTDI' when 'alumni_terbaik' then 'Alumni UTDI · lulusan terbaik' else 'Tanpa potongan' end;
 v_bersih:=v_total-v_potongan;v_bulanan:=floor(v_bersih::numeric/v_lama)::bigint;
 for v_i in 1..v_lama loop
  v_nominal:=case when v_i=v_lama then v_bersih-v_bulanan*(v_lama-1) else v_bulanan end;
  v_bulan:=(array['Agustus','September','Oktober','November','Desember','Januari','Februari','Maret','April','Mei','Juni','Juli'])[((v_i-1)%12)+1];
  v_jadwal:=v_jadwal||jsonb_build_array(jsonb_build_object('bulan_ke',v_i,'nama','SPP '||v_bulan,'nominal',v_nominal,'pertama',(p_cara='bulanan' and v_i<=v_a.bulan_awal) or (p_cara='semesteran' and v_i<=v_bulan_semester)));
  if v_i<=v_bulan_semester then
   v_semester:=v_semester+v_nominal;
   if p_cara='bulanan' then v_rincian:=v_rincian||jsonb_build_array(jsonb_build_object('kode','bulan_'||v_i,'nama','SPP '||v_bulan,'nominal',v_nominal,'pertama',v_i<=v_a.bulan_awal)); end if;
  end if;
  if (p_cara='bulanan' and v_i<=v_a.bulan_awal) or (p_cara='semesteran' and v_i<=v_bulan_semester) then v_awal:=v_awal+v_nominal; end if;
 end loop;
 if p_cara='semesteran' then
  v_rincian:=jsonb_build_array(jsonb_build_object('kode','s2_semester_1','nama','SPP semester 1 · '||v_bulan_semester||' bulan','nominal',v_awal,'pertama',true));
 end if;
 if p_cara='lunas' then
  v_awal:=v_bersih;
  v_rincian:=jsonb_build_array(jsonb_build_object('kode','s2_lunas','nama','Biaya kuliah '||v_lama||' bulan · lunas','nominal',v_bersih,'pertama',true));
 end if;
 if coalesce((v_dasar->>'kemahasiswaan')::bigint,0)>0 then
  v_awal:=v_awal+(v_dasar->>'kemahasiswaan')::bigint;
  v_semester:=v_semester+(v_dasar->>'kemahasiswaan')::bigint;
  v_rincian:=v_rincian||jsonb_build_array(jsonb_build_object('kode','kemahasiswaan','nama','Dana kemahasiswaan','nominal',(v_dasar->>'kemahasiswaan')::bigint,'pertama',true));
 end if;
 return v_dasar||jsonb_build_object('skema_s2',true,'cara_bayar_s2',p_cara,'kategori_s2',p_kategori,
  'nama_potongan_s2',v_nama,'potongan_alumni_s2',v_potongan_alumni,'potongan_terbaik_s2',v_potongan_terbaik,'potongan_lunas_s2',v_potongan_lunas,'potongan_lunas_gabung_alumni_s2',v_a.potongan_lunas_gabung_alumni,'potongan_terbaik_gabung_alumni_s2',v_a.potongan_terbaik_gabung_alumni,'potongan_lunas_gabung_terbaik_s2',v_a.potongan_lunas_gabung_terbaik,'total_sebelum_potongan_s2',v_total,'potongan_s2',v_potongan,
  'total_setelah_potongan_s2',v_bersih,'bulanan_s2',v_bulanan,'bulan_awal_s2',v_a.bulan_awal,
  'jadwal_s2',v_jadwal,'tagihan_pertama',v_awal,'semester_1',v_semester,'proyeksi_studi',v_bersih+coalesce((v_dasar->>'kemahasiswaan')::bigint,0),
  'rincian',v_rincian,'pembayaran_bulanan',p_cara='bulanan');
end $function$;

CREATE OR REPLACE FUNCTION public.hitung_ulang_potongan_spa(p_harga jsonb, p_nominal bigint, p_nama text, p_sumber text)
 RETURNS jsonb
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO ''
AS $function$
declare ipi bigint;umum bigint;bersih bigint;baris jsonb:='[]';jadwal jsonb:='[]';item jsonb;nominal bigint;terbagi bigint:=0;total bigint:=0;awal bigint:=0;urut int;jumlah int;
begin
 ipi:=(p_harga->>'ipi_awal')::bigint;
 if ipi is null or jsonb_array_length(p_harga->'jadwal_ipi')=0 then raise exception 'Tidak ada IPI pada pendaftaran ini'; end if;
 if p_nominal<0 or p_nominal>ipi then raise exception 'Potongan di luar nilai IPI'; end if;
 umum:=coalesce((p_harga->>'potongan_umum_asli')::bigint,(p_harga->>'potongan_umum')::bigint,(p_harga->>'potongan_ipi')::bigint,0);
 bersih:=ipi-p_nominal;jumlah:=jsonb_array_length(p_harga->'jadwal_ipi');
 for item in select value from jsonb_array_elements(p_harga->'jadwal_ipi') loop
  urut:=(item->>'urut')::int;
  nominal:=case when urut=jumlah then bersih-terbagi else round(bersih*(item->>'persen')::numeric/100)::bigint end;
  terbagi:=terbagi+nominal;
  jadwal:=jadwal||jsonb_build_array(item||jsonb_build_object('nominal',nominal));
 end loop;
 for item in select value from jsonb_array_elements(p_harga->'rincian') loop
  if left(item->>'kode',4)='ipi_' then
   select (value->>'nominal')::bigint into nominal from jsonb_array_elements(jadwal) where value->>'urut'=substring(item->>'kode' from 5);
   item:=item||jsonb_build_object('nominal',nominal);
  else nominal:=(item->>'nominal')::bigint; end if;
  if item->>'kode'='kemahasiswaan' then
   item:=item||jsonb_build_object('pertama',bersih=0 or exists(select 1 from jsonb_array_elements(jadwal) a where a->>'urut'='1' and (a->>'pertama')::boolean));
  end if;
  total:=total+nominal;
  if (item->>'pertama')::boolean then awal:=awal+nominal; end if;
  baris:=baris||jsonb_build_array(item);
 end loop;
 return (p_harga-'nama_potongan_khusus'-'potongan_keterangan_khusus'-'estimasi_potongan')||jsonb_build_object(
  'potongan_umum_asli',umum,'potongan_umum',case when p_sumber='umum' then umum else 0 end,
  'potongan_khusus',case when p_sumber='umum' then 0 else p_nominal end,'potongan_ipi',p_nominal,'ipi_bersih',bersih,
  'jadwal_ipi',jadwal,'rincian',baris,'tagihan_pertama',awal,'semester_1',total,
  'jenis_potongan_terpilih',p_sumber
 )||case when p_sumber='umum' then '{}'::jsonb else jsonb_build_object('nama_potongan_khusus',p_nama) end;
end $function$;

CREATE OR REPLACE FUNCTION public.hitung_paket_biaya_pmb(p_paket uuid, p_sks integer DEFAULT NULL::integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.paket_biaya_pmb%rowtype;k public.konfigurasi_pmb%rowtype;ipi_n bigint;anv bigint;awal bigint;baris jsonb:='[]';gel uuid;v_bulan integer;
begin
 select * into s from public.paket_biaya_pmb where id=p_paket and aktif;
 if not found then return null; end if;
 select * into k from public.konfigurasi_pmb where id=s.konfigurasi_id and (status='terbit' or public.admin_pmb());
 if not found then return null; end if;
 if exists(select 1 from public.program_studi ps where ps.kode=s.kode_prodi and ps.jenjang='S1')
    and s.jalur='rpl' and (s.ipi<>0 or s.satuan_berkala<>'bulan') then return null; end if;
 if s.kelas='karyawan' and (s.ipi<>0 or s.satuan_berkala<>'bulan') then return null; end if;
 if exists(select 1 from public.program_studi ps where ps.kode=s.kode_prodi and ps.jenjang='S2')
    and (s.ipi<>0 or s.satuan_berkala<>'bulan') then return null; end if;
 gel:=public.gelombang_aktif_pmb(k.id);
 if not public.petugas_pmb() and (gel is null or (s.gelombang_id is not null and s.gelombang_id<>gel)) then return null; end if;
 if s.jalur='rpl' and p_sks is not null and p_sks not between 0 and 60 then raise exception 'SKS Anvullen di luar batas'; end if;
 ipi_n:=s.ipi;anv:=s.anvullen_per_sks*coalesce(p_sks,0);
 baris:=jsonb_build_array(jsonb_build_object('kode','ipi','nama','IPI sekali bayar','nominal',ipi_n),jsonb_build_object('kode','kemahasiswaan','nama','Dana kemahasiswaan','nominal',s.kemahasiswaan),jsonb_build_object('kode','anvullen','nama','Anvullen '||coalesce(p_sks::text,'?')||' SKS × Rp'||s.anvullen_per_sks,'nominal',case when p_sks is null and s.jalur='rpl' then null else anv end),jsonb_build_object('kode','berkala_1','nama',case when s.satuan_berkala='bulan' then 'SPP Agustus' else 'SPP per '||s.satuan_berkala end,'nominal',s.biaya_berkala));
 if s.satuan_berkala='bulan' and s.biaya_berkala>0 then
  for v_bulan in 2..s.bulan_awal loop
   baris:=baris||jsonb_build_array(jsonb_build_object('kode','berkala_'||v_bulan,'nama','SPP '||(array['Agustus','September','Oktober','November','Desember','Januari','Februari','Maret','April','Mei','Juni','Juli'])[((v_bulan-1)%12)+1],'nominal',s.biaya_berkala));
  end loop;
 end if;
 if s.kemahasiswaan=0 then select jsonb_agg(a order by n) into baris from jsonb_array_elements(baris) with ordinality t(a,n) where a->>'kode'<>'kemahasiswaan'; end if;
 awal:=ipi_n+s.kemahasiswaan+anv+s.biaya_berkala*(case when s.satuan_berkala='bulan' then s.bulan_awal else 1 end);
 return jsonb_build_object('paket_id',s.id,'gelombang_id',gel,'nama_paket',s.nama,'kelompok',s.kelompok,'program',s.program,'hasil',s.hasil,'jalur',s.jalur,'kategori_rpl',s.kategori_rpl,'kelas',s.kelas,'cara_kuliah',s.cara_kuliah,'pembayar',s.pembayar,'biaya_daftar',s.biaya_daftar,'ipi_awal',ipi_n,'ipi_bersih',ipi_n,'potongan_ipi',0,'kemahasiswaan',s.kemahasiswaan,'anvullen_per_sks',s.anvullen_per_sks,'sks_anvullen',p_sks,'biaya_berkala',s.biaya_berkala,'satuan_berkala',s.satuan_berkala,'bulan_awal',s.bulan_awal,'tagihan_pertama',case when p_sks is null and s.jalur='rpl' then null else awal end,'rincian',baris,'menunggu_asesmen',s.jalur='rpl' and p_sks is null,'menunggu_hasil',s.tunggu_hasil);
end $function$;

CREATE OR REPLACE FUNCTION pmb_private.kirim_pendaftaran_paket(p_calon uuid, p_admin uuid, p_paket uuid, p_nama text, p_telepon text, p_sekolah text, p_harga jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.paket_biaya_pmb%rowtype;v uuid;q jsonb;k public.konfigurasi_pmb%rowtype;
begin
 if not pmb_private.calon_aktif(p_calon) then raise exception 'Hanya calon aktif'; end if;
 if length(trim(p_nama))<3 or length(trim(p_telepon))<8 or length(trim(p_sekolah))<2 then raise exception 'Lengkapi biodata'; end if;
 select * into s from public.paket_biaya_pmb where id=p_paket and aktif for share;
 if not found then raise exception 'Paket tidak tersedia'; end if;
 select * into k from public.konfigurasi_pmb where id=s.konfigurasi_id and status='terbit' and (now() at time zone 'Asia/Jakarta')::date between mulai and selesai for share;
 if not found then raise exception 'Periode tidak aktif'; end if;
 q:=public.hitung_paket_biaya_pmb(p_paket,null);
 if q is null or q is distinct from p_harga then raise exception 'Biaya atau gelombang berubah. Muat ulang'; end if;
 v:=gen_random_uuid();
 insert into public.pendaftaran(id,pengguna_id,konfigurasi_id,kode_prodi,nomor,nama,telepon,asal_sekolah,dasar_seleksi,cara_kuliah,rincian_biaya,gelombang_id,paket_biaya_id,hasil_pembiayaan)
 values(v,p_calon,s.konfigurasi_id,s.kode_prodi,'UTDI-'||upper(substr(replace(v::text,'-',''),1,12)),trim(p_nama),trim(p_telepon),trim(p_sekolah),case when s.jalur='rpl' then 'asesmen_rpl' else 'paket_khusus' end,s.cara_kuliah,q,(q->>'gelombang_id')::uuid,s.id,case when s.tunggu_hasil then 'menunggu' else s.hasil end);
 if s.biaya_daftar>0 and not s.tunggu_hasil then
  insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(v,'pendaftaran',s.biaya_daftar,now()+interval '7 days',jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',s.biaya_daftar)),s.pembayar);
 end if;
 if s.ipi_saat_daftar and s.ipi>0 then
  insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(v,'ipi',s.ipi+s.kemahasiswaan,now()+interval '7 days',jsonb_build_array(jsonb_build_object('kode','ipi','nama','IPI','nominal',s.ipi)) ||
   case when s.kemahasiswaan>0 then jsonb_build_array(jsonb_build_object('kode','kemahasiswaan','nama','Dana kemahasiswaan','nominal',s.kemahasiswaan)) else '[]'::jsonb end,s.pembayar);
 end if;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,petugas_id) values(v,'dikirim',coalesce(p_admin,p_calon));
 return v;
end $function$;

CREATE OR REPLACE FUNCTION public.terbitkan_tagihan_awal_paket(p_pendaftaran uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.pendaftaran%rowtype;s public.paket_biaya_pmb%rowtype;nominal bigint;rinc jsonb;ipi_tertagih bigint;dana_tertagih bigint;ipi_snapshot bigint;dana_snapshot bigint;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if p.status<>'diterima' or p.paket_biaya_id is null then raise exception 'Paket belum diterima'; end if;
 select * into s from public.paket_biaya_pmb where id=p.paket_biaya_id;
 if s.tunggu_hasil and p.hasil_pembiayaan='menunggu' then return; end if;
 if s.jalur='rpl' and p.sks_anvullen is null then raise exception 'Tetapkan SKS Anvullen lebih dulu'; end if;
 select coalesce(sum(t.nominal),0),coalesce(sum((select sum((x->>'nominal')::bigint) from jsonb_array_elements(t.rincian) x where x->>'kode'='kemahasiswaan')),0)
 into ipi_tertagih,dana_tertagih from public.tagihan t where t.pendaftaran_id=p.id and t.jenis='ipi';
 ipi_tertagih:=ipi_tertagih-dana_tertagih;
 ipi_snapshot:=(p.rincian_biaya->>'ipi_awal')::bigint;
 dana_snapshot:=coalesce((p.rincian_biaya->>'kemahasiswaan')::bigint,0);
 if (ipi_tertagih>0 and ipi_tertagih<>ipi_snapshot) or (dana_tertagih>0 and dana_tertagih<>dana_snapshot) then raise exception 'Tagihan IPI berbeda dari paket hasil. Perlu penyesuaian Keuangan.'; end if;
 nominal:=(p.rincian_biaya->>'tagihan_pertama')::bigint-ipi_tertagih-dana_tertagih;
 select coalesce(jsonb_agg(x order by n),'[]'::jsonb) into rinc from jsonb_array_elements(p.rincian_biaya->'rincian') with ordinality r(x,n)
 where (ipi_tertagih=0 or x->>'kode'<>'ipi') and (dana_tertagih=0 or x->>'kode'<>'kemahasiswaan');
 if s.biaya_daftar>0 and not (p.rincian_biaya ? 'verifikasi_tarif_kip') then insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(p.id,'pendaftaran',s.biaya_daftar,now()+interval '7 days',jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',s.biaya_daftar)),s.pembayar) on conflict(pendaftaran_id,jenis,urutan) do nothing; end if;
 if nominal>0 then insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(p.id,'kuliah_pertama',nominal,public.batas_tagihan_pertama_pmb(p.konfigurasi_id,coalesce(p.diterima_pada,now()),s.satuan_berkala='bulan'),rinc,s.pembayar) on conflict(pendaftaran_id,jenis,urutan) do nothing; end if;
end $function$;

CREATE OR REPLACE FUNCTION public.tetapkan_hasil_paket(p_pendaftaran uuid, p_hasil text, p_paket_tujuan uuid, p_catatan text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.pendaftaran%rowtype;asal public.paket_biaya_pmb%rowtype;tujuan public.paket_biaya_pmb%rowtype;h jsonb;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 if p_hasil not in ('lolos','tidak_lolos') or length(trim(coalesce(p_catatan,'')))<5 then raise exception 'Hasil dan catatan diperlukan'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if not found or p.hasil_pembiayaan<>'menunggu' then raise exception 'Pendaftaran tidak menunggu hasil'; end if;
 select * into asal from public.paket_biaya_pmb where id=p.paket_biaya_id;
 if p.mundur_pada is not null or p.status='ditolak' or p.rincian_biaya ? 'verifikasi_tarif_kip' then raise exception 'Keputusan awal sudah ditutup'; end if;
 if asal.kelompok='kip' and p_hasil='tidak_lolos' then
  if exists (select 1 from public.tagihan where pendaftaran_id=p.id and jenis='kuliah_pertama') then raise exception 'Periksa tagihan yang sudah terbit'; end if;
  update public.pendaftaran set rincian_biaya=rincian_biaya||jsonb_build_object('verifikasi_tarif_kip','menunggu') where id=p.id;
  insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'KIP tidak lolos. Menunggu verifikasi tarif oleh admin. '||trim(p_catatan),auth.uid());
  return;
 end if;
 select * into tujuan from public.paket_biaya_pmb where id=p_paket_tujuan and aktif and konfigurasi_id=p.konfigurasi_id and kode_prodi=p.kode_prodi and program=asal.program and hasil=p_hasil and kelompok=asal.kelompok and kelas=asal.kelas and (gelombang_id is null or gelombang_id=p.gelombang_id);
 if not found then raise exception 'Paket hasil tidak cocok'; end if;
 if exists(select 1 from public.tagihan where pendaftaran_id=p.id and jenis='kuliah_pertama') then raise exception 'Tagihan kuliah sudah dibuat; perlu penyesuaian Keuangan'; end if;
 h:=public.hitung_paket_biaya_pmb(tujuan.id,p.sks_anvullen);
 if h is null then raise exception 'Paket hasil tidak aktif'; end if;
 update public.pendaftaran set paket_biaya_id=tujuan.id,hasil_pembiayaan=p_hasil,rincian_biaya=h where id=p.id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'Hasil '||asal.program||': '||p_hasil||'. '||trim(p_catatan),auth.uid());
 if p.status='diterima' then perform public.terbitkan_tagihan_awal_paket(p.id); end if;
end $function$;

create function public.verifikasi_tarif_kip(p_pendaftaran uuid,p_tarif text,p_catatan text) returns void
language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype; asal public.paket_biaya_pmb%rowtype; tujuan uuid; harga jsonb; nominal bigint;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin dapat menetapkan tarif setelah hasil KIP'; end if;
 if p_tarif is null or p_tarif not in ('subsidi','normal') or length(trim(coalesce(p_catatan,'')))<5 then raise exception 'Pilih tarif dan isi catatan verifikasi'; end if;
 select * into strict p from public.pendaftaran where id=p_pendaftaran for update;
 select * into strict asal from public.paket_biaya_pmb where id=p.paket_biaya_id and kelompok='kip';
 if p.mundur_pada is not null or p.hasil_pembiayaan<>'menunggu' or p.rincian_biaya->>'verifikasi_tarif_kip' is distinct from 'menunggu' or p.status not in ('dikirim','diperiksa','diterima') then raise exception 'Tidak ada verifikasi tarif KIP yang menunggu'; end if;
 if exists(select 1 from public.tagihan where pendaftaran_id=p.id and jenis in ('kuliah_pertama','ipi')) then raise exception 'Tagihan sudah terbit. Perlu penyesuaian Keuangan.'; end if;
 if p_tarif='subsidi' then
  select id into tujuan from public.paket_biaya_pmb s where s.konfigurasi_id=p.konfigurasi_id and s.kode_prodi=p.kode_prodi and s.program=asal.program and s.kelompok='kip' and s.kelas=asal.kelas and s.aktif and s.hasil='tidak_lolos' and s.biaya_berkala=500000 and s.satuan_berkala='bulan' and s.pembayar='calon' and (s.gelombang_id is null or s.gelombang_id=p.gelombang_id)
  order by (s.gelombang_id is not null) desc,s.id fetch first 1 row only;
  if tujuan is null then raise exception 'Belum tersedia paket subsidi aktif Rp500.000 per bulan untuk prodi dan gelombang ini'; end if;
  harga:=public.hitung_paket_biaya_pmb(tujuan,p.sks_anvullen);
 else
  if asal.kelas<>'reguler' or asal.jalur<>'non_rpl' or not exists(select 1 from public.program_studi where kode=p.kode_prodi and jenjang='S1') then raise exception 'Tarif dasar Mandiri hanya tersedia untuk S1 Non-RPL pagi'; end if;
  harga:=pmb_private.hitung_biaya_gelombang(p.konfigurasi_id,p.kode_prodi,p.gelombang_id);
 end if;
 if harga is null or harga->>'tagihan_pertama' is null then raise exception 'Tarif tidak tersedia untuk prodi dan gelombang pendaftaran'; end if;
 harga:=harga||jsonb_build_object('gelombang_id',p.gelombang_id,'verifikasi_tarif_kip',p_tarif,'biaya_daftar',p.rincian_biaya->'biaya_daftar');
 update public.pendaftaran set paket_biaya_id=tujuan,hasil_pembiayaan='tidak_lolos',rincian_biaya=harga where id=p.id;
 update public.data_awal_pendaftaran set pembiayaan_diminati='Mandiri' where pendaftaran_id=p.id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'Tarif setelah verifikasi KIP: '||case p_tarif when 'subsidi' then 'Rp500.000/bulan' else 'Mandiri normal' end||'. '||trim(p_catatan),auth.uid());
 if p.status='diterima' then
  if tujuan is not null then perform public.terbitkan_tagihan_awal_paket(p.id);
  else
   nominal:=(harga->>'tagihan_pertama')::bigint;
   if nominal>0 then insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian) values(p.id,'kuliah_pertama',nominal,public.batas_tagihan_pertama_pmb(p.konfigurasi_id,p.diterima_pada,false),harga->'rincian'); end if;
  end if;
 end if;
end $$;

create function public.atur_matriks_semua_pmb(p_konfigurasi uuid,p_kunci text,p_buka boolean,p_metode boolean) returns void language plpgsql security definer set search_path='' as $$
declare g uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 for g in select id from public.gelombang_pmb where konfigurasi_id=p_konfigurasi order by id for update loop
  perform public.atur_matriks_pmb(g,p_kunci,p_buka,p_metode);
 end loop;
 if not found then raise exception 'Gelombang belum tersedia'; end if;
end $$;

revoke all on function public.verifikasi_tarif_kip(uuid,text,text) from public,anon; grant execute on function public.verifikasi_tarif_kip(uuid,text,text) to authenticated;

revoke all on function public.atur_matriks_semua_pmb(uuid,text,boolean,boolean) from public,anon; grant execute on function public.atur_matriks_semua_pmb(uuid,text,boolean,boolean) to authenticated;
