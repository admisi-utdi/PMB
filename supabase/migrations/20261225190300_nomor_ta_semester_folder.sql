-- Nomor berurutan berlaku untuk pendaftaran baru. Nomor lama tetap utuh.
alter table public.konfigurasi_pmb
 add column if not exists tahun_akademik_mulai integer,
 add column if not exists semester_masuk text not null default 'ganjil';

update public.konfigurasi_pmb
 set tahun_akademik_mulai=coalesce((substring(nama from '(20[0-9]{2})'))::integer,extract(year from mulai)::integer,extract(year from current_date)::integer)
 where tahun_akademik_mulai is null;
alter table public.konfigurasi_pmb alter column tahun_akademik_mulai set not null;
alter table public.konfigurasi_pmb
 add constraint konfigurasi_pmb_tahun_akademik_check check (tahun_akademik_mulai between 2000 and 2099),
 add constraint konfigurasi_pmb_semester_masuk_check check (semester_masuk in ('ganjil','genap'));

create table public.nomor_urut_pmb (
 tahun_akademik_mulai integer primary key,
 nomor_terakhir integer not null check (nomor_terakhir between 0 and 99999)
);
alter table public.nomor_urut_pmb enable row level security;
revoke all on public.nomor_urut_pmb from public,anon,authenticated;
insert into public.nomor_urut_pmb(tahun_akademik_mulai,nomor_terakhir)
select k.tahun_akademik_mulai,max(right(p.nomor,5)::integer)
from public.pendaftaran p join public.konfigurasi_pmb k on k.id=p.konfigurasi_id
where p.nomor ~ '^[0-9]{7}$' and left(p.nomor,2)=right(k.tahun_akademik_mulai::text,2)
group by k.tahun_akademik_mulai;

create function public.nomori_pendaftaran_pmb() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_tahun integer;v_semester text;v_urutan integer;v_jenjang text;
begin
 select tahun_akademik_mulai,semester_masuk into v_tahun,v_semester
 from public.konfigurasi_pmb where id=new.konfigurasi_id;
 if v_tahun is null then raise exception 'Tahun akademik belum ditetapkan'; end if;
 select jenjang into v_jenjang from public.program_studi where kode=new.kode_prodi;
 if new.paket_biaya_id is null and v_jenjang='S1' and v_semester='genap' then
  raise exception 'Reguler S1 hanya dibuka pada semester ganjil';
 end if;
 insert into public.nomor_urut_pmb(tahun_akademik_mulai,nomor_terakhir)
 values(v_tahun,1)
 on conflict(tahun_akademik_mulai) do update
 set nomor_terakhir=public.nomor_urut_pmb.nomor_terakhir+1
 returning nomor_terakhir into v_urutan;
 if v_urutan>99999 then raise exception 'Kapasitas nomor pendaftaran tahun akademik % telah habis',v_tahun; end if;
 new.nomor:=right(v_tahun::text,2)||lpad(v_urutan::text,5,'0');
 return new;
end $$;
create trigger nomori_pendaftaran_pmb before insert on public.pendaftaran
for each row execute function public.nomori_pendaftaran_pmb();
revoke all on function public.nomori_pendaftaran_pmb() from public,anon,authenticated;

-- Salinan rancangan mempertahankan TA/semester; nama TA baru boleh diatur admin.
alter function public.buat_rancangan_pmb(text) rename to buat_rancangan_pmb_sebelum_ta;
revoke all on function public.buat_rancangan_pmb_sebelum_ta(text) from public,anon,authenticated;
create function public.buat_rancangan_pmb(p_nama text) returns uuid
language plpgsql security definer set search_path='' as $$
declare v uuid;v_tahun integer;v_lama public.konfigurasi_pmb%rowtype;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 v:=public.buat_rancangan_pmb_sebelum_ta(p_nama);
 select * into v_lama from public.konfigurasi_pmb where status='terbit' order by terbit_pada desc limit 1;
 v_tahun:=(substring(p_nama from '(20[0-9]{2})'))::integer;
 update public.konfigurasi_pmb set
  tahun_akademik_mulai=coalesce(v_tahun,v_lama.tahun_akademik_mulai,extract(year from current_date)::integer),
  semester_masuk=coalesce(v_lama.semester_masuk,'ganjil')
 where id=v;
 return v;
end $$;
revoke all on function public.buat_rancangan_pmb(text) from public,anon;
grant execute on function public.buat_rancangan_pmb(text) to authenticated;

alter function public.simpan_rancangan_pmb(uuid,jsonb,jsonb) rename to simpan_rancangan_pmb_sebelum_ta;
revoke all on function public.simpan_rancangan_pmb_sebelum_ta(uuid,jsonb,jsonb) from public,anon,authenticated;
create function public.simpan_rancangan_pmb(p_id uuid,p_konfigurasi jsonb,p_prodi jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare v_tahun integer;v_semester text;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 v_tahun:=nullif(p_konfigurasi->>'tahun_akademik_mulai','')::integer;
 v_semester:=p_konfigurasi->>'semester_masuk';
 if v_tahun is null or v_tahun not between 2000 and 2099 or v_semester is null or v_semester not in ('ganjil','genap') then
  raise exception 'Tahun akademik atau semester masuk tidak valid'; end if;
 perform public.simpan_rancangan_pmb_sebelum_ta(p_id,p_konfigurasi,p_prodi);
 update public.konfigurasi_pmb set tahun_akademik_mulai=v_tahun,semester_masuk=v_semester where id=p_id;
end $$;
revoke all on function public.simpan_rancangan_pmb(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.simpan_rancangan_pmb(uuid,jsonb,jsonb) to authenticated;

create table public.folder_drive_pmb (
 pendaftaran_id uuid primary key references public.pendaftaran(id) on delete cascade,
 id_drive text unique,
 nama_folder text not null,
 dibuat_pada timestamptz not null default now()
);
alter table public.folder_drive_pmb enable row level security;
revoke all on public.folder_drive_pmb from public,anon,authenticated;
