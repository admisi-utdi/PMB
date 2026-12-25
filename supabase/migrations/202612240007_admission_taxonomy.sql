-- Pisahkan skema masuk, dasar seleksi, kanal, kriteria, dan pembiayaan.
-- RPL dan bantuan biaya tetap draft sampai alur asesmen/tarifnya ditetapkan.
insert into public.pathways(id,name,kind,description) values
  ('tka','Nilai TKA','selection','Seleksi menggunakan nilai Tes Kemampuan Akademik jika ditetapkan UTDI.')
on conflict (id) do update set name=excluded.name,kind=excluded.kind,description=excluded.description;

-- Kolom penawaran lama sudah mengenal Eksternal dan Alumni, tetapi belum Internal.
-- Alumni dipertahankan untuk kompatibilitas penawaran lama, tidak dijadikan dasar seleksi baru.
alter table public.offers drop constraint offers_rpl_variant_check;
alter table public.offers add constraint offers_rpl_variant_check
  check (rpl_variant in ('none','internal','external','alumni'));

alter table public.pmb_matrix_extra_options drop constraint pmb_matrix_extra_options_dimension_check;
alter table public.pmb_matrix_extra_options add constraint pmb_matrix_extra_options_dimension_check
  check (dimension in ('class_type','rpl_variant','funding','pathway','learning_mode','payment_mode',
    'admission_scheme','admission_channel','applicant_criterion'));

-- Centang seleksi yang pernah dibuat berarti skema Non-RPL tersedia.
insert into public.pmb_matrix_extra_options(config_version_id,program_id,dimension,option_key,enabled)
select distinct config_version_id,program_id,'admission_scheme','non_rpl',true
from public.regular_matrix_options where dimension='pathway' and enabled
on conflict (config_version_id,program_id,dimension,option_key)
do update set enabled=true;

-- Penawaran Reguler lama memakai biaya sendiri; tampilkan status itu secara eksplisit.
insert into public.pmb_matrix_extra_options(config_version_id,program_id,dimension,option_key,enabled)
select distinct config_version_id,program_id,'funding','self',true
from public.regular_matrix_options where dimension='pathway' and enabled
on conflict (config_version_id,program_id,dimension,option_key) do nothing;

-- Pindahkan Kemitraan dan Alumni dari kelompok seleksi tanpa menghilangkan pilihan admin.
insert into public.pmb_matrix_extra_options(config_version_id,program_id,dimension,option_key,enabled)
select config_version_id,program_id,'admission_channel','partnership',enabled
from public.regular_matrix_options where dimension='pathway' and option_key='kemitraan'
on conflict (config_version_id,program_id,dimension,option_key)
do update set enabled=excluded.enabled;
insert into public.pmb_matrix_extra_options(config_version_id,program_id,dimension,option_key,enabled)
select config_version_id,program_id,'applicant_criterion','alumni',enabled
from public.regular_matrix_options where dimension='pathway' and option_key='alumni'
on conflict (config_version_id,program_id,dimension,option_key)
do update set enabled=excluded.enabled;
delete from public.regular_matrix_options
where dimension='pathway' and option_key in ('kemitraan','alumni');

-- Versi draft yang mengalami pemindahan perlu disusun ulang sebelum terbit.
update public.config_versions v set regular_matrix_revision=regular_matrix_revision+1
where status='draft' and exists (
  select 1 from public.pmb_matrix_extra_options x where x.config_version_id=v.id
    and x.dimension in ('admission_channel','applicant_criterion'));

create or replace function public.admin_set_pmb_matrix_extra_option(
  p_version_id uuid,p_program_id text,p_dimension text,p_option_key text,p_enabled boolean
)
returns void language plpgsql security definer set search_path='' as $$
declare v_degree text;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  perform 1 from public.config_versions where id=p_version_id and status='draft' for update;
  if not found then raise exception 'Pilih versi draft'; end if;
  select degree into v_degree from public.programs where id=p_program_id and visible;
  if v_degree is null then raise exception 'Prodi tidak ditemukan'; end if;
  if not (
    p_dimension='admission_scheme' and p_option_key='non_rpl'
    or p_dimension='admission_channel' and p_option_key='partnership'
    or p_dimension='applicant_criterion' and p_option_key='alumni'
    or p_dimension='class_type' and p_option_key in ('regular','employee')
    or p_dimension='rpl_variant' and p_option_key in ('internal','external')
    or p_dimension='funding' and p_option_key in ('self','kipk','subsidy','partnership')
    or v_degree='S2' and p_dimension='pathway' and exists
      (select 1 from public.pathways where id=p_option_key and visible and kind='selection')
    or v_degree='S2' and p_dimension='learning_mode' and p_option_key in ('offline','smart_learning','hybrid')
    or v_degree='S2' and p_dimension='payment_mode' and p_option_key in ('monthly','semester','full')
  ) then raise exception 'Opsi PMB tidak valid'; end if;
  insert into public.pmb_matrix_extra_options values
    (p_version_id,p_program_id,p_dimension,p_option_key,p_enabled)
  on conflict (config_version_id,program_id,dimension,option_key)
  do update set enabled=excluded.enabled;
  if p_dimension='admission_scheme' and p_option_key='non_rpl'
    or p_dimension='funding' and p_option_key='self' and v_degree='S1'
    or p_dimension='class_type' and p_option_key='regular' and v_degree='S1' then
    update public.config_versions set regular_matrix_revision=regular_matrix_revision+1
    where id=p_version_id;
  end if;
end;
$$;

-- Basis seleksi S1 hanya nilai/dokumen/tes. Kanal Kemitraan diatur terpisah.
create or replace function public.admin_set_regular_matrix_option(
  p_version_id uuid,p_program_id text,p_dimension text,p_option_key text,p_enabled boolean
)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  perform 1 from public.config_versions where id=p_version_id and status='draft' for update;
  if not found then raise exception 'Pilih versi draft'; end if;
  if not exists(select 1 from public.programs where id=p_program_id and degree='S1' and visible) then
    raise exception 'Prodi S1 tidak ditemukan';
  end if;
  if not (
    p_dimension='pathway' and exists(select 1 from public.pathways
      where id=p_option_key and visible and kind='selection')
    or p_dimension='learning_mode' and p_option_key in ('offline','smart_learning','hybrid')
    or p_dimension='payment_mode' and p_option_key in ('monthly','semester','full')
  ) then raise exception 'Opsi matriks Reguler tidak valid'; end if;
  insert into public.regular_matrix_options(config_version_id,program_id,dimension,option_key,enabled)
  values (p_version_id,p_program_id,p_dimension,p_option_key,p_enabled)
  on conflict (config_version_id,program_id,dimension,option_key)
  do update set enabled=excluded.enabled;
  update public.config_versions set regular_matrix_revision=regular_matrix_revision+1
  where id=p_version_id;
end;
$$;

-- Jangan bentuk penawaran Non-RPL bila skemanya ditutup pada prodi tersebut.
alter function public.admin_generate_regular_matrix_offers(uuid)
  rename to admin_generate_regular_matrix_offers_with_class;
revoke all on function public.admin_generate_regular_matrix_offers_with_class(uuid)
  from public,anon,authenticated;
create function public.admin_generate_regular_matrix_offers(p_version_id uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare v_program_id text;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  for v_program_id in select distinct program_id from public.regular_matrix_options
    where config_version_id=p_version_id and dimension='pathway' and enabled loop
    if not exists (select 1 from public.pmb_matrix_extra_options
      where config_version_id=p_version_id and program_id=v_program_id
        and dimension='admission_scheme' and option_key='non_rpl' and enabled) then
      raise exception 'Aktifkan skema Non-RPL untuk prodi %',v_program_id;
    end if;
    if not exists (select 1 from public.pmb_matrix_extra_options
      where config_version_id=p_version_id and program_id=v_program_id
        and dimension='funding' and option_key='self' and enabled) then
      raise exception 'Aktifkan pembiayaan Biaya sendiri untuk penawaran otomatis prodi %',v_program_id;
    end if;
  end loop;
  return public.admin_generate_regular_matrix_offers_with_class(p_version_id);
end;
$$;
revoke all on function public.admin_generate_regular_matrix_offers(uuid) from public,anon;
grant execute on function public.admin_generate_regular_matrix_offers(uuid) to authenticated;
