-- Perluasan matriks admin: kelas, pembiayaan, RPL, S2, dan tarif flat.
-- Seluruh data tetap berada pada versi draft; tarif rujukan SK tidak mengisi tagihan otomatis.
insert into public.pathways(id,name,kind) values
  ('prestasi','Prestasi','selection'),('tes','Tes/Seleksi','selection')
on conflict (id) do update set name=excluded.name,kind=excluded.kind;

create table public.pmb_matrix_extra_options (
  config_version_id uuid not null references public.config_versions(id) on delete cascade,
  program_id text not null references public.programs(id),
  dimension text not null check (dimension in ('class_type','rpl_variant','funding','pathway','learning_mode','payment_mode')),
  option_key text not null,
  enabled boolean not null default false,
  primary key (config_version_id, program_id, dimension, option_key)
);

-- Kelas Reguler untuk prodi yang sudah diisi admin pada matriks versi sebelumnya.
insert into public.pmb_matrix_extra_options(config_version_id,program_id,dimension,option_key,enabled)
select distinct config_version_id,program_id,'class_type','regular',true
from public.regular_matrix_options where enabled
on conflict do nothing;

create table public.pmb_rpl_tariffs (
  config_version_id uuid not null references public.config_versions(id) on delete cascade,
  program_id text not null references public.programs(id),
  registration_fee_idr bigint check (registration_fee_idr >= 0),
  student_fee_idr bigint check (student_fee_idr >= 0),
  spp_monthly_idr bigint check (spp_monthly_idr >= 0),
  anvulen_internal_per_sks_idr bigint check (anvulen_internal_per_sks_idr >= 0),
  anvulen_external_per_sks_idr bigint check (anvulen_external_per_sks_idr >= 0),
  starts_on date,
  ends_on date,
  requirements text not null default '',
  primary key (config_version_id,program_id),
  check (starts_on is null or ends_on is null or starts_on <= ends_on)
);

create table public.pmb_flat_tariffs (
  config_version_id uuid not null references public.config_versions(id) on delete cascade,
  program_id text not null references public.programs(id),
  category text not null check (category in ('s2','employee')),
  monthly_idr bigint check (monthly_idr >= 0),
  assumed_months integer check (assumed_months > 0),
  estimated_total_idr bigint check (estimated_total_idr >= 0),
  starts_on date,
  ends_on date,
  terms text not null default '',
  primary key (config_version_id,program_id,category),
  check (starts_on is null or ends_on is null or starts_on <= ends_on)
);

create table public.pmb_rpl_tariff_references (
  academic_year text not null,
  program_id text not null references public.programs(id),
  source_label text not null,
  registration_fee_idr bigint not null,
  student_fee_idr bigint not null,
  spp_monthly_idr bigint not null,
  anvulen_internal_per_sks_idr bigint not null,
  anvulen_external_per_sks_idr bigint not null,
  primary key (academic_year,program_id)
);
insert into public.pmb_rpl_tariff_references values
  ('2027/2028','IF','SK Rektor 358/2026',350000,1000000,1200000,25000,50000),
  ('2027/2028','SI','SK Rektor 358/2026',350000,1000000,1200000,25000,50000),
  ('2027/2028','TK','SK Rektor 358/2026',350000,1000000,1200000,25000,50000),
  ('2027/2028','BD','SK Rektor 358/2026',350000,1000000,1200000,25000,50000);

create table public.pmb_flat_tariff_references (
  academic_year text not null,
  program_id text not null references public.programs(id),
  category text not null check (category in ('s2','employee')),
  source_label text not null,
  monthly_idr bigint not null,
  assumed_months integer not null,
  estimated_total_idr bigint not null,
  primary key (academic_year,program_id,category)
);
insert into public.pmb_flat_tariff_references values
  ('2027/2028','MTI','s2','SK Rektor 358/2026',2000000,18,36000000),
  ('2027/2028','IF','employee','SK Rektor 358/2026',1200000,48,57600000),
  ('2027/2028','SI','employee','SK Rektor 358/2026',1200000,48,57600000);

alter table public.pmb_matrix_extra_options enable row level security;
alter table public.pmb_rpl_tariffs enable row level security;
alter table public.pmb_flat_tariffs enable row level security;
alter table public.pmb_rpl_tariff_references enable row level security;
alter table public.pmb_flat_tariff_references enable row level security;
create policy "admin reads pmb matrix extras" on public.pmb_matrix_extra_options
  for select to authenticated using (public.is_pmb_admin());
create policy "admin reads rpl tariffs" on public.pmb_rpl_tariffs
  for select to authenticated using (public.is_pmb_admin());
create policy "admin reads flat tariffs" on public.pmb_flat_tariffs
  for select to authenticated using (public.is_pmb_admin());
create policy "admin reads rpl reference" on public.pmb_rpl_tariff_references
  for select to authenticated using (public.is_pmb_admin());
create policy "admin reads flat reference" on public.pmb_flat_tariff_references
  for select to authenticated using (public.is_pmb_admin());
grant select on public.pmb_matrix_extra_options,public.pmb_rpl_tariffs,public.pmb_flat_tariffs,
  public.pmb_rpl_tariff_references,public.pmb_flat_tariff_references to authenticated;

create function public.admin_set_pmb_matrix_extra_option(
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
    p_dimension='class_type' and p_option_key in ('regular','employee')
    or p_dimension='rpl_variant' and v_degree='S1' and p_option_key in ('internal','external')
    or p_dimension='funding' and v_degree='S1' and p_option_key in ('kipk','subsidy')
    or v_degree='S2' and p_dimension='pathway' and exists
      (select 1 from public.pathways where id=p_option_key and visible and kind in ('selection','other','partnership'))
    or v_degree='S2' and p_dimension='learning_mode' and p_option_key in ('offline','smart_learning','hybrid')
    or v_degree='S2' and p_dimension='payment_mode' and p_option_key in ('monthly','semester','full')
  ) then raise exception 'Opsi PMB tidak valid'; end if;
  insert into public.pmb_matrix_extra_options values
    (p_version_id,p_program_id,p_dimension,p_option_key,p_enabled)
  on conflict (config_version_id,program_id,dimension,option_key)
  do update set enabled=excluded.enabled;
  if p_dimension='class_type' and p_option_key='regular' and v_degree='S1' then
    update public.config_versions set regular_matrix_revision=regular_matrix_revision+1
      where id=p_version_id;
  end if;
end;
$$;

create function public.admin_save_pmb_rpl_tariffs(p_version_id uuid,p_rows jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare v_row record; v_count integer:=0;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  perform 1 from public.config_versions where id=p_version_id and status='draft' for update;
  if not found then raise exception 'Pilih versi draft'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'Data RPL tidak valid'; end if;
  for v_row in select * from jsonb_to_recordset(p_rows) as x(
    program_id text,registration_fee_idr bigint,student_fee_idr bigint,spp_monthly_idr bigint,
    anvulen_internal_per_sks_idr bigint,anvulen_external_per_sks_idr bigint,
    starts_on date,ends_on date,requirements text
  ) loop
    if not exists(select 1 from public.programs where id=v_row.program_id and degree='S1' and visible) then
      raise exception 'Prodi RPL harus S1';
    end if;
    insert into public.pmb_rpl_tariffs values
      (p_version_id,v_row.program_id,v_row.registration_fee_idr,v_row.student_fee_idr,
       v_row.spp_monthly_idr,v_row.anvulen_internal_per_sks_idr,
       v_row.anvulen_external_per_sks_idr,v_row.starts_on,v_row.ends_on,
       coalesce(v_row.requirements,''))
    on conflict (config_version_id,program_id)
    do update set registration_fee_idr=excluded.registration_fee_idr,
      student_fee_idr=excluded.student_fee_idr,spp_monthly_idr=excluded.spp_monthly_idr,
      anvulen_internal_per_sks_idr=excluded.anvulen_internal_per_sks_idr,
      anvulen_external_per_sks_idr=excluded.anvulen_external_per_sks_idr,
      starts_on=excluded.starts_on,ends_on=excluded.ends_on,requirements=excluded.requirements;
    v_count:=v_count+1;
  end loop;
  return v_count;
end;
$$;

create function public.admin_save_pmb_flat_tariffs(p_version_id uuid,p_rows jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare v_row record; v_count integer:=0; v_degree text;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  perform 1 from public.config_versions where id=p_version_id and status='draft' for update;
  if not found then raise exception 'Pilih versi draft'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'Data biaya flat tidak valid'; end if;
  for v_row in select * from jsonb_to_recordset(p_rows) as x(
    program_id text,category text,monthly_idr bigint,assumed_months integer,
    estimated_total_idr bigint,starts_on date,ends_on date,terms text
  ) loop
    select degree into v_degree from public.programs where id=v_row.program_id and visible;
    if v_degree is null or not (v_row.category='s2' and v_degree='S2'
      or v_row.category='employee' and v_degree='S1') then
      raise exception 'Kategori biaya flat tidak sesuai prodi';
    end if;
    insert into public.pmb_flat_tariffs values
      (p_version_id,v_row.program_id,v_row.category,v_row.monthly_idr,
       v_row.assumed_months,v_row.estimated_total_idr,v_row.starts_on,
       v_row.ends_on,coalesce(v_row.terms,''))
    on conflict (config_version_id,program_id,category)
    do update set monthly_idr=excluded.monthly_idr,assumed_months=excluded.assumed_months,
      estimated_total_idr=excluded.estimated_total_idr,starts_on=excluded.starts_on,
      ends_on=excluded.ends_on,terms=excluded.terms;
    v_count:=v_count+1;
  end loop;
  return v_count;
end;
$$;

-- Fungsi pembentuk penawaran Reguler tetap hanya untuk prodi yang kelas Regulernya dibuka.
alter function public.admin_generate_regular_matrix_offers(uuid)
  rename to admin_generate_regular_matrix_offers_base;
revoke all on function public.admin_generate_regular_matrix_offers_base(uuid)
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
        and dimension='class_type' and option_key='regular' and enabled) then
      raise exception 'Aktifkan kelas Reguler untuk prodi %',v_program_id;
    end if;
  end loop;
  return public.admin_generate_regular_matrix_offers_base(p_version_id);
end;
$$;

-- Salin data tambahan saat admin membuat draft dari versi terbit.
alter function public.admin_clone_published_version(text)
  rename to admin_clone_published_version_with_regular;
revoke all on function public.admin_clone_published_version_with_regular(text)
  from public,anon,authenticated;
create function public.admin_clone_published_version(p_label text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_source uuid; v_target uuid;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  select id into v_source from public.config_versions where status='published'
    order by published_at desc limit 1;
  v_target:=public.admin_clone_published_version_with_regular(p_label);
  if v_source is null then return v_target; end if;
  insert into public.pmb_matrix_extra_options
    select v_target,program_id,dimension,option_key,enabled
    from public.pmb_matrix_extra_options where config_version_id=v_source;
  insert into public.pmb_rpl_tariffs
    select v_target,program_id,registration_fee_idr,student_fee_idr,spp_monthly_idr,
      anvulen_internal_per_sks_idr,anvulen_external_per_sks_idr,starts_on,ends_on,requirements
    from public.pmb_rpl_tariffs where config_version_id=v_source;
  insert into public.pmb_flat_tariffs
    select v_target,program_id,category,monthly_idr,assumed_months,estimated_total_idr,
      starts_on,ends_on,terms
    from public.pmb_flat_tariffs where config_version_id=v_source;
  return v_target;
end;
$$;

revoke all on function public.admin_set_pmb_matrix_extra_option(uuid,text,text,text,boolean) from public,anon;
grant execute on function public.admin_set_pmb_matrix_extra_option(uuid,text,text,text,boolean) to authenticated;
revoke all on function public.admin_save_pmb_rpl_tariffs(uuid,jsonb) from public,anon;
grant execute on function public.admin_save_pmb_rpl_tariffs(uuid,jsonb) to authenticated;
revoke all on function public.admin_save_pmb_flat_tariffs(uuid,jsonb) from public,anon;
grant execute on function public.admin_save_pmb_flat_tariffs(uuid,jsonb) to authenticated;
revoke all on function public.admin_generate_regular_matrix_offers(uuid) from public,anon;
grant execute on function public.admin_generate_regular_matrix_offers(uuid) to authenticated;
revoke all on function public.admin_clone_published_version(text) from public,anon;
grant execute on function public.admin_clone_published_version(text) to authenticated;

