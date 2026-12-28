-- NULL retains the calculation already published for earlier PMB versions.
alter table public.aturan_biaya_s2 add column gabung_tiga boolean;

create function pmb_private.skenario_potongan_s2(total bigint, aturan public.aturan_biaya_s2)
returns table(kode text,diizinkan boolean,alumni bigint,terbaik bigint,sekaligus bigint,neto bigint)
language sql immutable set search_path='' as $$
 select k,izin,a,t,s,total-a-t-s
 from (values ('-',true),('a',true),('t',true),('s',true),
  ('at',aturan.potongan_terbaik_gabung_alumni),('as',aturan.potongan_lunas_gabung_alumni),
  ('ts',aturan.potongan_lunas_gabung_terbaik),('ats',coalesce(aturan.gabung_tiga,
    aturan.potongan_terbaik_gabung_alumni and aturan.potongan_lunas_gabung_alumni and aturan.potongan_lunas_gabung_terbaik))) v(k,izin)
 cross join lateral (select case when strpos(k,'a')>0 then least(total,aturan.potongan_alumni) else 0 end a) x
 cross join lateral (select case when strpos(k,'t')>0 then round((total-a)*aturan.potongan_terbaik_persen/100)::bigint else 0 end t) y
 cross join lateral (select case when strpos(k,'s')>0 then least(total-a-t,aturan.potongan_lunas) else 0 end s) z
$$;

create function pmb_private.pilih_potongan_s2(total bigint, aturan public.aturan_biaya_s2,kategori text,cara text)
returns table(kode text,alumni bigint,terbaik bigint,sekaligus bigint) language plpgsql immutable set search_path='' as $$
declare lama text;
begin
 -- Preserve the previous category priority until an admin explicitly saves the new policy.
 if aturan.gabung_tiga is null then
  lama:=case when kategori='alumni' or (kategori='alumni_terbaik' and aturan.potongan_terbaik_gabung_alumni) then 'a' else '' end
       ||case when kategori='alumni_terbaik' then 't' else '' end;
  if cara='lunas' and (lama='' or lama='a' and aturan.potongan_lunas_gabung_alumni or lama='t' and aturan.potongan_lunas_gabung_terbaik
    or lama='at' and aturan.potongan_lunas_gabung_alumni and aturan.potongan_lunas_gabung_terbaik) then lama:=lama||'s'; end if;
  lama:=coalesce(nullif(lama,''),'-');
 end if;
 return query select x.kode,x.alumni,x.terbaik,x.sekaligus from pmb_private.skenario_potongan_s2(total,aturan) x
 where x.diizinkan and (lama is null or x.kode=lama)
  and (strpos(x.kode,'a')=0 or kategori in ('alumni','alumni_terbaik'))
  and (strpos(x.kode,'t')=0 or kategori='alumni_terbaik') and (strpos(x.kode,'s')=0 or cara='lunas')
 order by x.neto,length(nullif(x.kode,'-')) asc nulls first,x.kode limit 1;
end $$;

-- Save amounts, pair rules and the three-way rule in one draft transaction.
create function public.simpan_kombinasi_s2(p_konfigurasi uuid,p_prodi text,p_bulan_awal integer,p_alumni bigint,p_terbaik numeric,p_lunas bigint,
 p_lunas_gabung_alumni boolean,p_terbaik_gabung_alumni boolean,p_lunas_gabung_terbaik boolean,p_gabung_tiga boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 perform 1 from public.konfigurasi_pmb where id=p_konfigurasi and status='rancangan' for update;
 if not found or p_gabung_tiga is null then raise exception 'Pilih rancangan dan tentukan izin kombinasi'; end if;
 perform public.simpan_aturan_biaya_s2(p_konfigurasi,p_prodi,p_bulan_awal,p_alumni,p_terbaik,p_lunas,p_lunas_gabung_alumni,p_terbaik_gabung_alumni,p_lunas_gabung_terbaik);
 update public.aturan_biaya_s2 set gabung_tiga=p_gabung_tiga where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
end $$;

create function public.pratinjau_kombinasi_s2(p_konfigurasi uuid,p_prodi text,p_aturan jsonb)
returns table(kode text,diizinkan boolean,alumni bigint,terbaik bigint,sekaligus bigint,neto bigint)
language plpgsql stable security definer set search_path='' as $$
declare aturan public.aturan_biaya_s2%rowtype; total bigint;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 select * into strict aturan from public.aturan_biaya_s2 where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 select spp_bulanan*lama_bulan into strict total from public.pengaturan_prodi where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 aturan:=jsonb_populate_record(aturan,p_aturan);
 if aturan.potongan_alumni not between 0 and total or aturan.potongan_lunas not between 0 and total or aturan.potongan_terbaik_persen not between 0 and 100 then raise exception 'Periksa nominal dan persentase potongan sebelum melihat simulasi'; end if;
 return query select * from pmb_private.skenario_potongan_s2(total,aturan);
end $$;
CREATE OR REPLACE FUNCTION public.salin_aturan_biaya_s2()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if exists(select 1 from public.program_studi where kode=new.kode_prodi and jenjang='S2') then
  insert into public.aturan_biaya_s2(
   konfigurasi_id,kode_prodi,bulan_awal,potongan_alumni,potongan_terbaik_persen,potongan_lunas,
   potongan_lunas_gabung_alumni,potongan_terbaik_gabung_alumni,potongan_lunas_gabung_terbaik,gabung_tiga
  )
  select new.konfigurasi_id,new.kode_prodi,coalesce(a.bulan_awal,3),coalesce(a.potongan_alumni,5000000),
   coalesce(a.potongan_terbaik_persen,50),coalesce(a.potongan_lunas,0),
   coalesce(a.potongan_lunas_gabung_alumni,true),coalesce(a.potongan_terbaik_gabung_alumni,false),
   coalesce(a.potongan_lunas_gabung_terbaik,true),a.gabung_tiga
  from (select 1) x left join lateral (
   select z.* from public.aturan_biaya_s2 z join public.konfigurasi_pmb k on k.id=z.konfigurasi_id
   where z.kode_prodi=new.kode_prodi and k.status='terbit' order by k.terbit_pada desc limit 1
  ) a on true
  on conflict(konfigurasi_id,kode_prodi) do nothing;
 end if;
 return new;
end $function$;
CREATE OR REPLACE FUNCTION public.hitung_biaya_s2(p_konfigurasi uuid, p_prodi text, p_cara_bayar text, p_kategori text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_dasar jsonb; v_aturan public.aturan_biaya_s2%rowtype; v_prodi public.pengaturan_prodi%rowtype;
 v_kombinasi text;v_total bigint;v_potongan bigint;v_potongan_alumni bigint;v_potongan_terbaik bigint;v_potongan_lunas bigint;v_bersih bigint;v_bulanan bigint;v_nominal bigint;v_awal bigint:=0;v_semester bigint:=0;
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
 select kode,alumni,terbaik,sekaligus into strict v_kombinasi,v_potongan_alumni,v_potongan_terbaik,v_potongan_lunas from pmb_private.pilih_potongan_s2(v_total,v_aturan,p_kategori,p_cara_bayar);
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
  'kombinasi_s2',v_kombinasi,'aturan_potongan_s2',jsonb_build_object('potongan_alumni',v_aturan.potongan_alumni,'potongan_terbaik_persen',v_aturan.potongan_terbaik_persen,'potongan_lunas',v_aturan.potongan_lunas,'potongan_lunas_gabung_alumni',v_aturan.potongan_lunas_gabung_alumni,'potongan_terbaik_gabung_alumni',v_aturan.potongan_terbaik_gabung_alumni,'potongan_lunas_gabung_terbaik',v_aturan.potongan_lunas_gabung_terbaik,'gabung_tiga',v_aturan.gabung_tiga),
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
 v_kombinasi text;v_total bigint;v_potongan bigint;v_potongan_alumni bigint;v_potongan_terbaik bigint;v_potongan_lunas bigint;v_bersih bigint;v_bulanan bigint;v_nominal bigint;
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
 if v_dasar ? 'aturan_potongan_s2' then v_a:=jsonb_populate_record(v_a,v_dasar->'aturan_potongan_s2'); end if;
 v_total:=(v_dasar->>'total_sebelum_potongan_s2')::bigint;
 v_lama:=(v_dasar->>'lama_bulan')::integer;
 if v_total is null or v_lama is null or v_lama<1 or v_bulan_semester is null then raise exception 'Snapshot tarif S2 tidak lengkap'; end if;
 select kode,alumni,terbaik,sekaligus into strict v_kombinasi,v_potongan_alumni,v_potongan_terbaik,v_potongan_lunas from pmb_private.pilih_potongan_s2(v_total,v_a,p_kategori,p_cara);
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
  'kombinasi_s2',v_kombinasi,'aturan_potongan_s2',jsonb_build_object('potongan_alumni',v_a.potongan_alumni,'potongan_terbaik_persen',v_a.potongan_terbaik_persen,'potongan_lunas',v_a.potongan_lunas,'potongan_lunas_gabung_alumni',v_a.potongan_lunas_gabung_alumni,'potongan_terbaik_gabung_alumni',v_a.potongan_terbaik_gabung_alumni,'potongan_lunas_gabung_terbaik',v_a.potongan_lunas_gabung_terbaik,'gabung_tiga',v_a.gabung_tiga),
  'nama_potongan_s2',v_nama,'potongan_alumni_s2',v_potongan_alumni,'potongan_terbaik_s2',v_potongan_terbaik,'potongan_lunas_s2',v_potongan_lunas,'potongan_lunas_gabung_alumni_s2',v_a.potongan_lunas_gabung_alumni,'potongan_terbaik_gabung_alumni_s2',v_a.potongan_terbaik_gabung_alumni,'potongan_lunas_gabung_terbaik_s2',v_a.potongan_lunas_gabung_terbaik,'total_sebelum_potongan_s2',v_total,'potongan_s2',v_potongan,
  'total_setelah_potongan_s2',v_bersih,'bulanan_s2',v_bulanan,'bulan_awal_s2',v_a.bulan_awal,
  'jadwal_s2',v_jadwal,'tagihan_pertama',v_awal,'semester_1',v_semester,'proyeksi_studi',v_bersih+coalesce((v_dasar->>'kemahasiswaan')::bigint,0),
  'rincian',v_rincian,'pembayaran_bulanan',p_cara='bulanan');
end $function$;
revoke all on function pmb_private.skenario_potongan_s2(bigint,public.aturan_biaya_s2) from public,anon,authenticated;
revoke all on function pmb_private.pilih_potongan_s2(bigint,public.aturan_biaya_s2,text,text) from public,anon,authenticated;
revoke all on function public.pratinjau_kombinasi_s2(uuid,text,jsonb) from public,anon;
grant execute on function public.pratinjau_kombinasi_s2(uuid,text,jsonb) to authenticated;
revoke all on function public.simpan_kombinasi_s2(uuid,text,integer,bigint,numeric,bigint,boolean,boolean,boolean,boolean) from public,anon;
grant execute on function public.simpan_kombinasi_s2(uuid,text,integer,bigint,numeric,bigint,boolean,boolean,boolean,boolean) to authenticated;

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
 insert into public.konfigurasi_pmb(nama,tahun_akademik_mulai)
 values(trim(p_nama),coalesce(substring(p_nama from '(20[0-9]{2})')::integer,
 (select tahun_akademik_mulai from public.konfigurasi_pmb where status='terbit' order by terbit_pada desc limit 1),
 extract(year from current_date)::integer)) returning id into v;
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
