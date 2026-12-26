-- Tiga pasangan potongan S2 dapat diatur terpisah.
-- Alumni + Terbaik tetap terpisah saat migrasi; Lunas + Alumni dan Lunas + Terbaik tetap boleh digabung.
alter table public.aturan_biaya_s2
 add column potongan_terbaik_gabung_alumni boolean not null default false,
 add column potongan_lunas_gabung_terbaik boolean not null default true;

create or replace function public.salin_aturan_biaya_s2()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.program_studi where kode=new.kode_prodi and jenjang='S2') then
  insert into public.aturan_biaya_s2(
   konfigurasi_id,kode_prodi,bulan_awal,potongan_alumni,potongan_terbaik_persen,potongan_lunas,
   potongan_lunas_gabung_alumni,potongan_terbaik_gabung_alumni,potongan_lunas_gabung_terbaik
  )
  select new.konfigurasi_id,new.kode_prodi,coalesce(a.bulan_awal,3),coalesce(a.potongan_alumni,5000000),
   coalesce(a.potongan_terbaik_persen,50),coalesce(a.potongan_lunas,0),
   coalesce(a.potongan_lunas_gabung_alumni,true),coalesce(a.potongan_terbaik_gabung_alumni,false),
   coalesce(a.potongan_lunas_gabung_terbaik,true)
  from (select 1) x left join lateral (
   select z.* from public.aturan_biaya_s2 z join public.konfigurasi_pmb k on k.id=z.konfigurasi_id
   where z.kode_prodi=new.kode_prodi and k.status='terbit' order by k.terbit_pada desc limit 1
  ) a on true
  on conflict(konfigurasi_id,kode_prodi) do nothing;
 end if;
 return new;
end $$;

drop function public.simpan_aturan_biaya_s2(uuid,text,integer,bigint,numeric,bigint,boolean);
create function public.simpan_aturan_biaya_s2(
 p_konfigurasi uuid,p_prodi text,p_bulan_awal integer,p_alumni bigint,p_terbaik numeric,p_lunas bigint,
 p_lunas_gabung_alumni boolean,p_terbaik_gabung_alumni boolean,p_lunas_gabung_terbaik boolean
)
returns void language plpgsql security definer set search_path='' as $$
declare v_lama integer; v_total bigint;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 if not exists(select 1 from public.konfigurasi_pmb where id=p_konfigurasi and status='rancangan') then raise exception 'Buat rancangan sebelum mengubah biaya S2'; end if;
 select lama_bulan,spp_bulanan*lama_bulan into v_lama,v_total from public.pengaturan_prodi p
 join public.program_studi s on s.kode=p.kode_prodi where p.konfigurasi_id=p_konfigurasi and p.kode_prodi=p_prodi and s.jenjang='S2';
 if not found or p_bulan_awal not between 1 and least(v_lama,12) or p_alumni not between 0 and v_total
  or p_terbaik not between 0 and 100 or p_lunas not between 0 and v_total
  or p_lunas_gabung_alumni is null or p_terbaik_gabung_alumni is null or p_lunas_gabung_terbaik is null then
  raise exception 'Aturan biaya S2 tidak valid'; end if;
 insert into public.aturan_biaya_s2(
  konfigurasi_id,kode_prodi,bulan_awal,potongan_alumni,potongan_terbaik_persen,potongan_lunas,
  potongan_lunas_gabung_alumni,potongan_terbaik_gabung_alumni,potongan_lunas_gabung_terbaik
 ) values(
  p_konfigurasi,p_prodi,p_bulan_awal,p_alumni,p_terbaik,p_lunas,
  p_lunas_gabung_alumni,p_terbaik_gabung_alumni,p_lunas_gabung_terbaik
 )
 on conflict(konfigurasi_id,kode_prodi) do update set
  bulan_awal=excluded.bulan_awal,potongan_alumni=excluded.potongan_alumni,
  potongan_terbaik_persen=excluded.potongan_terbaik_persen,potongan_lunas=excluded.potongan_lunas,
  potongan_lunas_gabung_alumni=excluded.potongan_lunas_gabung_alumni,
  potongan_terbaik_gabung_alumni=excluded.potongan_terbaik_gabung_alumni,
  potongan_lunas_gabung_terbaik=excluded.potongan_lunas_gabung_terbaik;
end $$;
revoke all on function public.simpan_aturan_biaya_s2(uuid,text,integer,bigint,numeric,bigint,boolean,boolean,boolean) from public,anon;
grant execute on function public.simpan_aturan_biaya_s2(uuid,text,integer,bigint,numeric,bigint,boolean,boolean,boolean) to authenticated;

create or replace function public.hitung_biaya_s2(p_konfigurasi uuid,p_prodi text,p_cara_bayar text,p_kategori text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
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
 return v_dasar||jsonb_build_object('skema_s2',true,'cara_bayar_s2',p_cara_bayar,'kategori_s2',p_kategori,
  'nama_potongan_s2',v_nama,'potongan_alumni_s2',v_potongan_alumni,'potongan_terbaik_s2',v_potongan_terbaik,'potongan_lunas_s2',v_potongan_lunas,'potongan_lunas_gabung_alumni_s2',v_aturan.potongan_lunas_gabung_alumni,'potongan_terbaik_gabung_alumni_s2',v_aturan.potongan_terbaik_gabung_alumni,'potongan_lunas_gabung_terbaik_s2',v_aturan.potongan_lunas_gabung_terbaik,'total_sebelum_potongan_s2',v_total,'potongan_s2',v_potongan,
  'total_setelah_potongan_s2',v_bersih,'bulanan_s2',v_bulanan,'bulan_awal_s2',v_aturan.bulan_awal,
  'lama_bulan',v_prodi.lama_bulan,'jadwal_s2',v_jadwal,'tagihan_pertama',v_awal,
  'semester_1',v_semester,'proyeksi_studi',v_bersih,'rincian',v_rincian,
  'pembayaran_bulanan',p_cara_bayar='bulanan');
end $$;

create or replace function public.hitung_biaya_s2_dari_snapshot(p_pendaftaran uuid,p_cara text,p_kategori text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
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
 return v_dasar||jsonb_build_object('skema_s2',true,'cara_bayar_s2',p_cara,'kategori_s2',p_kategori,
  'nama_potongan_s2',v_nama,'potongan_alumni_s2',v_potongan_alumni,'potongan_terbaik_s2',v_potongan_terbaik,'potongan_lunas_s2',v_potongan_lunas,'potongan_lunas_gabung_alumni_s2',v_a.potongan_lunas_gabung_alumni,'potongan_terbaik_gabung_alumni_s2',v_a.potongan_terbaik_gabung_alumni,'potongan_lunas_gabung_terbaik_s2',v_a.potongan_lunas_gabung_terbaik,'total_sebelum_potongan_s2',v_total,'potongan_s2',v_potongan,
  'total_setelah_potongan_s2',v_bersih,'bulanan_s2',v_bulanan,'bulan_awal_s2',v_a.bulan_awal,
  'jadwal_s2',v_jadwal,'tagihan_pertama',v_awal,'semester_1',v_semester,'proyeksi_studi',v_bersih,
  'rincian',v_rincian,'pembayaran_bulanan',p_cara='bulanan');
end $$;


