-- Aturan S2 mengurangi total SPP masa studi, bukan IPI.
create table public.aturan_biaya_s2 (
 konfigurasi_id uuid not null references public.konfigurasi_pmb(id) on delete cascade,
 kode_prodi text not null references public.program_studi(kode),
 bulan_awal integer not null default 3 check (bulan_awal between 1 and 12),
 potongan_alumni bigint not null default 5000000 check (potongan_alumni >= 0),
 potongan_terbaik_persen numeric(5,2) not null default 50 check (potongan_terbaik_persen between 0 and 100),
 primary key(konfigurasi_id,kode_prodi)
);
alter table public.aturan_biaya_s2 enable row level security;
grant select on public.aturan_biaya_s2 to anon,authenticated;
create policy baca_aturan_biaya_s2 on public.aturan_biaya_s2 for select to anon,authenticated
 using (exists(select 1 from public.konfigurasi_pmb k where k.id=konfigurasi_id and (k.status='terbit' or public.admin_pmb())));
insert into public.aturan_biaya_s2(konfigurasi_id,kode_prodi)
 select p.konfigurasi_id,p.kode_prodi from public.pengaturan_prodi p
 join public.program_studi s on s.kode=p.kode_prodi where s.jenjang='S2';

-- Pengaturan pada rancangan baru mewarisi nilai S2 versi tayang.
create function public.salin_aturan_biaya_s2() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.program_studi where kode=new.kode_prodi and jenjang='S2') then
  insert into public.aturan_biaya_s2(konfigurasi_id,kode_prodi,bulan_awal,potongan_alumni,potongan_terbaik_persen)
  select new.konfigurasi_id,new.kode_prodi,coalesce(a.bulan_awal,3),coalesce(a.potongan_alumni,5000000),coalesce(a.potongan_terbaik_persen,50)
  from (select 1) x left join lateral (
   select z.* from public.aturan_biaya_s2 z join public.konfigurasi_pmb k on k.id=z.konfigurasi_id
   where z.kode_prodi=new.kode_prodi and k.status='terbit' order by k.terbit_pada desc limit 1
  ) a on true
  on conflict(konfigurasi_id,kode_prodi) do nothing;
 end if;
 return new;
end $$;
create trigger salin_aturan_biaya_s2 after insert on public.pengaturan_prodi
 for each row execute function public.salin_aturan_biaya_s2();

create function public.simpan_aturan_biaya_s2(p_konfigurasi uuid,p_prodi text,p_bulan_awal integer,p_alumni bigint,p_terbaik numeric)
returns void language plpgsql security definer set search_path='' as $$
declare v_lama integer; v_total bigint;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 if not exists(select 1 from public.konfigurasi_pmb where id=p_konfigurasi and status='rancangan') then raise exception 'Buat rancangan sebelum mengubah biaya S2'; end if;
 select lama_bulan,spp_bulanan*lama_bulan into v_lama,v_total from public.pengaturan_prodi p
 join public.program_studi s on s.kode=p.kode_prodi where p.konfigurasi_id=p_konfigurasi and p.kode_prodi=p_prodi and s.jenjang='S2';
 if not found or p_bulan_awal not between 1 and least(v_lama,12) or p_alumni not between 0 and v_total or p_terbaik not between 0 and 100 then
  raise exception 'Aturan biaya S2 tidak valid'; end if;
 insert into public.aturan_biaya_s2(konfigurasi_id,kode_prodi,bulan_awal,potongan_alumni,potongan_terbaik_persen)
 values(p_konfigurasi,p_prodi,p_bulan_awal,p_alumni,p_terbaik)
 on conflict(konfigurasi_id,kode_prodi) do update set bulan_awal=excluded.bulan_awal,potongan_alumni=excluded.potongan_alumni,potongan_terbaik_persen=excluded.potongan_terbaik_persen;
end $$;
revoke all on function public.simpan_aturan_biaya_s2(uuid,text,integer,bigint,numeric) from public,anon;
grant execute on function public.simpan_aturan_biaya_s2(uuid,text,integer,bigint,numeric) to authenticated;

create function public.hitung_biaya_s2(p_konfigurasi uuid,p_prodi text,p_cara_bayar text,p_kategori text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_dasar jsonb; v_aturan public.aturan_biaya_s2%rowtype; v_prodi public.pengaturan_prodi%rowtype;
 v_total bigint;v_potongan bigint;v_bersih bigint;v_bulanan bigint;v_nominal bigint;v_awal bigint:=0;v_semester bigint:=0;
 v_jadwal jsonb:='[]';v_rincian jsonb:='[]';v_i integer;v_bulan text;v_nama text;
begin
 if p_cara_bayar not in ('bulanan','lunas') or p_kategori not in ('umum','alumni','alumni_terbaik') then raise exception 'Pilihan biaya S2 tidak valid'; end if;
 if not exists(select 1 from public.program_studi where kode=p_prodi and jenjang='S2') then raise exception 'Aturan ini hanya untuk S2'; end if;
 v_dasar:=public.hitung_biaya_pmb(p_konfigurasi,p_prodi);
 if v_dasar is null then return null; end if;
 select * into v_prodi from public.pengaturan_prodi where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 select * into v_aturan from public.aturan_biaya_s2 where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 if not found then raise exception 'Aturan biaya S2 belum tersedia'; end if;
 if v_prodi.lama_bulan < v_aturan.bulan_awal or v_prodi.bulan_semester_1>v_prodi.lama_bulan then raise exception 'Jumlah bulan S2 tidak sesuai'; end if;
 v_total:=(v_dasar->>'proyeksi_studi')::bigint;
 v_potongan:=case p_kategori when 'alumni' then least(v_total,v_aturan.potongan_alumni)
  when 'alumni_terbaik' then round(v_total*v_aturan.potongan_terbaik_persen/100)::bigint else 0 end;
 v_nama:=case p_kategori when 'alumni' then 'Alumni UTDI' when 'alumni_terbaik' then 'Alumni UTDI · lulusan terbaik' else 'Tanpa potongan' end;
 v_bersih:=v_total-v_potongan;v_bulanan:=floor(v_bersih::numeric/v_prodi.lama_bulan)::bigint;
 for v_i in 1..v_prodi.lama_bulan loop
  v_nominal:=case when v_i=v_prodi.lama_bulan then v_bersih-v_bulanan*(v_prodi.lama_bulan-1) else v_bulanan end;
  v_bulan:=(array['Agustus','September','Oktober','November','Desember','Januari','Februari','Maret','April','Mei','Juni','Juli'])[((v_i-1)%12)+1];
  v_jadwal:=v_jadwal||jsonb_build_array(jsonb_build_object('bulan_ke',v_i,'nama','SPP '||v_bulan,'nominal',v_nominal,'pertama',p_cara_bayar='bulanan' and v_i<=v_aturan.bulan_awal));
  if v_i<=v_prodi.bulan_semester_1 then
   v_semester:=v_semester+v_nominal;
   if p_cara_bayar='bulanan' then v_rincian:=v_rincian||jsonb_build_array(jsonb_build_object('kode','bulan_'||v_i,'nama','SPP '||v_bulan,'nominal',v_nominal,'pertama',v_i<=v_aturan.bulan_awal)); end if;
  end if;
  if v_i<=v_aturan.bulan_awal then v_awal:=v_awal+v_nominal; end if;
 end loop;
 if p_cara_bayar='lunas' then
  v_awal:=v_bersih;
  v_rincian:=jsonb_build_array(jsonb_build_object('kode','s2_lunas','nama','Biaya kuliah '||v_prodi.lama_bulan||' bulan · lunas','nominal',v_bersih,'pertama',true));
 end if;
 return v_dasar||jsonb_build_object('skema_s2',true,'cara_bayar_s2',p_cara_bayar,'kategori_s2',p_kategori,
  'nama_potongan_s2',v_nama,'total_sebelum_potongan_s2',v_total,'potongan_s2',v_potongan,
  'total_setelah_potongan_s2',v_bersih,'bulanan_s2',v_bulanan,'bulan_awal_s2',v_aturan.bulan_awal,
  'lama_bulan',v_prodi.lama_bulan,'jadwal_s2',v_jadwal,'tagihan_pertama',v_awal,
  'semester_1',v_semester,'proyeksi_studi',v_bersih,'rincian',v_rincian,
  'pembayaran_bulanan',p_cara_bayar='bulanan');
end $$;
revoke all on function public.hitung_biaya_s2(uuid,text,text,text) from public;
grant execute on function public.hitung_biaya_s2(uuid,text,text,text) to anon,authenticated;
