-- Matriks S1 Reguler disimpan per versi. Centang dan tarif draft tidak langsung tampil ke publik.
alter table public.config_versions
  add column regular_matrix_revision integer not null default 0,
  add column regular_generated_revision integer not null default -1;

alter table public.offers add column source text not null default 'manual'
  check (source in ('manual', 'regular_matrix'));

create table public.regular_matrix_options (
  config_version_id uuid not null references public.config_versions(id) on delete cascade,
  program_id text not null references public.programs(id),
  dimension text not null check (dimension in ('pathway', 'learning_mode', 'payment_mode')),
  option_key text not null,
  enabled boolean not null default false,
  primary key (config_version_id, program_id, dimension, option_key)
);

create table public.regular_matrix_tariffs (
  config_version_id uuid not null references public.config_versions(id) on delete cascade,
  program_id text not null references public.programs(id),
  learning_mode text not null check (learning_mode in ('offline', 'smart_learning', 'hybrid')),
  payment_mode text not null check (payment_mode in ('monthly', 'semester', 'full')),
  ipi_total_idr bigint check (ipi_total_idr >= 0),
  spp_fixed_idr bigint check (spp_fixed_idr >= 0),
  spp_variable_per_sks_idr bigint check (spp_variable_per_sks_idr >= 0),
  assumed_sks integer check (assumed_sks > 0),
  registration_fee_idr bigint check (registration_fee_idr >= 0),
  first_installment_idr bigint check (first_installment_idr >= 0),
  first_semester_total_idr bigint check (first_semester_total_idr >= 0),
  starts_on date,
  ends_on date,
  terms text not null default '',
  primary key (config_version_id, program_id, learning_mode, payment_mode),
  check (starts_on is null or ends_on is null or starts_on <= ends_on),
  check (first_installment_idr is null or first_semester_total_idr is null
    or first_semester_total_idr >= first_installment_idr)
);

-- Angka rujukan yang terbaca pada SK 358, bukan biaya daftar atau kebijakan angsuran.
create table public.regular_tariff_references (
  academic_year text not null,
  program_id text not null references public.programs(id),
  source_label text not null,
  ipi_total_idr bigint not null,
  spp_fixed_idr bigint not null,
  spp_variable_per_sks_idr bigint not null,
  assumed_sks integer not null,
  primary key (academic_year, program_id)
);
insert into public.regular_tariff_references
  (academic_year, program_id, source_label, ipi_total_idr, spp_fixed_idr, spp_variable_per_sks_idr, assumed_sks)
values
  ('2027/2028','IF','SK Rektor 358/2026',15000000,2000000,200000,18),
  ('2027/2028','SI','SK Rektor 358/2026',15000000,2000000,200000,18),
  ('2027/2028','TK','SK Rektor 358/2026',15000000,2000000,200000,18),
  ('2027/2028','BD','SK Rektor 358/2026',15000000,2000000,200000,18),
  ('2027/2028','MR','SK Rektor 358/2026',10000000,2000000,200000,18);

alter table public.regular_matrix_options enable row level security;
alter table public.regular_matrix_tariffs enable row level security;
alter table public.regular_tariff_references enable row level security;
create policy "admin reads regular options" on public.regular_matrix_options
  for select to authenticated using (public.is_pmb_admin());
create policy "admin reads regular tariffs" on public.regular_matrix_tariffs
  for select to authenticated using (public.is_pmb_admin());
create policy "admin reads tariff references" on public.regular_tariff_references
  for select to authenticated using (public.is_pmb_admin());
grant select on public.regular_matrix_options, public.regular_matrix_tariffs,
  public.regular_tariff_references to authenticated;

create function public.admin_set_regular_matrix_option(
  p_version_id uuid, p_program_id text, p_dimension text, p_option_key text, p_enabled boolean
)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  perform 1 from public.config_versions where id = p_version_id and status = 'draft' for update;
  if not found then raise exception 'Pilih versi draft'; end if;
  if not exists (select 1 from public.programs where id = p_program_id and degree = 'S1' and visible) then
    raise exception 'Prodi S1 tidak ditemukan';
  end if;
  if not (p_dimension = 'pathway' and exists
      (select 1 from public.pathways where id = p_option_key and visible and kind in ('selection','other','partnership'))
    or p_dimension = 'learning_mode' and p_option_key in ('offline','smart_learning','hybrid')
    or p_dimension = 'payment_mode' and p_option_key in ('monthly','semester','full')) then
    raise exception 'Opsi Reguler tidak valid';
  end if;
  insert into public.regular_matrix_options(config_version_id,program_id,dimension,option_key,enabled)
  values (p_version_id,p_program_id,p_dimension,p_option_key,p_enabled)
  on conflict (config_version_id,program_id,dimension,option_key)
  do update set enabled = excluded.enabled;
  update public.config_versions set regular_matrix_revision = regular_matrix_revision + 1
    where id = p_version_id;
end;
$$;

create function public.admin_save_regular_matrix_tariffs(p_version_id uuid, p_rows jsonb)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_row record;
  v_count integer := 0;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  perform 1 from public.config_versions where id = p_version_id and status = 'draft' for update;
  if not found then raise exception 'Pilih versi draft'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'Data tarif tidak valid'; end if;
  for v_row in select * from jsonb_to_recordset(p_rows) as x(
    program_id text, learning_mode text, payment_mode text,
    ipi_total_idr bigint, spp_fixed_idr bigint, spp_variable_per_sks_idr bigint,
    assumed_sks integer, registration_fee_idr bigint, first_installment_idr bigint,
    first_semester_total_idr bigint, starts_on date, ends_on date, terms text
  ) loop
    if not exists (select 1 from public.programs where id = v_row.program_id and degree = 'S1' and visible)
      or v_row.learning_mode not in ('offline','smart_learning','hybrid')
      or v_row.payment_mode not in ('monthly','semester','full') then
      raise exception 'Baris tarif Reguler tidak valid';
    end if;
    insert into public.regular_matrix_tariffs values (
      p_version_id, v_row.program_id, v_row.learning_mode, v_row.payment_mode,
      v_row.ipi_total_idr, v_row.spp_fixed_idr, v_row.spp_variable_per_sks_idr,
      v_row.assumed_sks, v_row.registration_fee_idr, v_row.first_installment_idr,
      v_row.first_semester_total_idr, v_row.starts_on, v_row.ends_on,
      coalesce(v_row.terms,'')
    ) on conflict (config_version_id,program_id,learning_mode,payment_mode)
    do update set ipi_total_idr=excluded.ipi_total_idr,
      spp_fixed_idr=excluded.spp_fixed_idr,
      spp_variable_per_sks_idr=excluded.spp_variable_per_sks_idr,
      assumed_sks=excluded.assumed_sks,
      registration_fee_idr=excluded.registration_fee_idr,
      first_installment_idr=excluded.first_installment_idr,
      first_semester_total_idr=excluded.first_semester_total_idr,
      starts_on=excluded.starts_on, ends_on=excluded.ends_on, terms=excluded.terms;
    v_count := v_count + 1;
  end loop;
  if v_count > 0 then
    update public.config_versions set regular_matrix_revision = regular_matrix_revision + 1
      where id = p_version_id;
  end if;
  return v_count;
end;
$$;

create function public.admin_generate_regular_matrix_offers(p_version_id uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_version public.config_versions%rowtype;
  v_tariff public.regular_matrix_tariffs%rowtype;
  v_program public.programs%rowtype;
  v_pathway public.pathways%rowtype;
  v_mode text;
  v_payment text;
  v_count integer := 0;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  select * into v_version from public.config_versions where id=p_version_id and status='draft' for update;
  if not found then raise exception 'Pilih versi draft'; end if;
  if not exists (select 1 from public.regular_matrix_options
    where config_version_id=p_version_id and dimension='pathway' and enabled) then
    raise exception 'Centang setidaknya satu jalur';
  end if;
  -- Seluruh validasi selesai sebelum penawaran lama dari matriks diganti.
  for v_program in select distinct p.* from public.programs p
    join public.regular_matrix_options o on o.program_id=p.id
    where o.config_version_id=p_version_id and o.dimension='pathway' and o.enabled
  loop
    if not exists (select 1 from public.regular_matrix_options where config_version_id=p_version_id
      and program_id=v_program.id and dimension='learning_mode' and enabled)
      or not exists (select 1 from public.regular_matrix_options where config_version_id=p_version_id
      and program_id=v_program.id and dimension='payment_mode' and enabled) then
      raise exception 'Lengkapi cara kuliah dan bayar untuk %', v_program.name;
    end if;
    for v_mode in select option_key from public.regular_matrix_options where config_version_id=p_version_id
      and program_id=v_program.id and dimension='learning_mode' and enabled loop
      for v_payment in select option_key from public.regular_matrix_options where config_version_id=p_version_id
        and program_id=v_program.id and dimension='payment_mode' and enabled loop
        select * into v_tariff from public.regular_matrix_tariffs where config_version_id=p_version_id
          and program_id=v_program.id and learning_mode=v_mode and payment_mode=v_payment;
        if not found or v_tariff.ipi_total_idr is null or v_tariff.spp_fixed_idr is null
          or v_tariff.spp_variable_per_sks_idr is null or v_tariff.assumed_sks is null
          or v_tariff.registration_fee_idr is null or v_tariff.first_installment_idr is null
          or v_tariff.first_semester_total_idr is null or v_tariff.starts_on is null or v_tariff.ends_on is null then
          raise exception 'Tarif atau kebijakan tagihan belum lengkap: %, %, %',v_program.name,v_mode,v_payment;
        end if;
      end loop;
    end loop;
  end loop;
  delete from public.offers where config_version_id=p_version_id and source='regular_matrix';
  for v_program in select distinct p.* from public.programs p
    join public.regular_matrix_options o on o.program_id=p.id
    where o.config_version_id=p_version_id and o.dimension='pathway' and o.enabled
  loop
    for v_pathway in select j.* from public.pathways j join public.regular_matrix_options o
      on o.option_key=j.id where o.config_version_id=p_version_id and o.program_id=v_program.id
      and o.dimension='pathway' and o.enabled loop
      for v_tariff in select t.* from public.regular_matrix_tariffs t
        join public.regular_matrix_options lm on lm.config_version_id=t.config_version_id
          and lm.program_id=t.program_id and lm.dimension='learning_mode'
          and lm.option_key=t.learning_mode and lm.enabled
        join public.regular_matrix_options pm on pm.config_version_id=t.config_version_id
          and pm.program_id=t.program_id and pm.dimension='payment_mode'
          and pm.option_key=t.payment_mode and pm.enabled
        where t.config_version_id=p_version_id and t.program_id=v_program.id loop
        perform public.admin_create_offer(p_version_id,v_program.id,v_pathway.id,
          v_program.name || ' Reguler - ' || v_pathway.name || ' - ' || v_tariff.payment_mode,
          v_tariff.learning_mode,'regular','none','self',v_tariff.payment_mode,
          v_tariff.starts_on,v_tariff.ends_on,v_tariff.terms,
          jsonb_build_array(
            jsonb_build_object('code','registration','label','Biaya pendaftaran',
              'amount_idr',v_tariff.registration_fee_idr,'charge_at','registration','semester_multiplier',0,'sort_order',0),
            jsonb_build_object('code','first_installment','label','Angsuran pertama',
              'amount_idr',v_tariff.first_installment_idr,'charge_at','first_installment','semester_multiplier',1,'sort_order',1),
            jsonb_build_object('code','first_semester_remaining','label','Sisa estimasi semester pertama',
              'amount_idr',v_tariff.first_semester_total_idr-v_tariff.first_installment_idr,
              'charge_at','later','semester_multiplier',1,'sort_order',2)
          ));
        update public.offers set source='regular_matrix' where config_version_id=p_version_id
          and program_id=v_program.id and pathway_id=v_pathway.id
          and learning_mode=v_tariff.learning_mode and payment_mode=v_tariff.payment_mode
          and class_type='regular' and rpl_variant='none' and funding_type='self';
        v_count := v_count + 1;
      end loop;
    end loop;
  end loop;
  update public.config_versions set regular_generated_revision=regular_matrix_revision
    where id=p_version_id;
  return v_count;
end;
$$;

create function public.guard_regular_matrix_publish()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status='published' and old.status='draft'
    and exists (select 1 from public.regular_matrix_options
      where config_version_id=new.id)
    and new.regular_generated_revision <> new.regular_matrix_revision then
    raise exception 'Matriks Reguler berubah. Susun ulang penawaran sebelum terbit';
  end if;
  return new;
end;
$$;
create trigger guard_regular_matrix_publish before update on public.config_versions
for each row execute function public.guard_regular_matrix_publish();

-- Salin matriks ketika admin membuat draft dari versi terbit. Penawaran hasil
-- matriks disusun ulang pada draft baru agar selalu sesuai revisi terakhir.
alter function public.admin_clone_published_version(text) rename to admin_clone_published_version_base;
revoke all on function public.admin_clone_published_version_base(text) from public, anon, authenticated;
create function public.admin_clone_published_version(p_label text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_source uuid;
  v_target uuid;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  select id into v_source from public.config_versions where status='published'
    order by published_at desc limit 1;
  v_target := public.admin_clone_published_version_base(p_label);
  if v_source is null then return v_target; end if;
  delete from public.offers o where o.config_version_id=v_target and exists (
    select 1 from public.offers s where s.config_version_id=v_source
      and s.source='regular_matrix' and s.program_id=o.program_id
      and s.pathway_id=o.pathway_id and s.learning_mode=o.learning_mode
      and s.payment_mode=o.payment_mode and s.class_type=o.class_type
      and s.rpl_variant=o.rpl_variant and s.funding_type=o.funding_type
  );
  insert into public.regular_matrix_options
    select v_target,program_id,dimension,option_key,enabled
    from public.regular_matrix_options where config_version_id=v_source;
  insert into public.regular_matrix_tariffs
    select v_target,program_id,learning_mode,payment_mode,ipi_total_idr,spp_fixed_idr,
      spp_variable_per_sks_idr,assumed_sks,registration_fee_idr,first_installment_idr,
      first_semester_total_idr,starts_on,ends_on,terms
    from public.regular_matrix_tariffs where config_version_id=v_source;
  update public.config_versions set regular_matrix_revision=(select regular_matrix_revision
    from public.config_versions where id=v_source), regular_generated_revision=-1
    where id=v_target;
  return v_target;
end;
$$;
revoke all on function public.admin_clone_published_version(text) from public,anon;
grant execute on function public.admin_clone_published_version(text) to authenticated;

revoke all on function public.admin_set_regular_matrix_option(uuid,text,text,text,boolean) from public,anon;
grant execute on function public.admin_set_regular_matrix_option(uuid,text,text,text,boolean) to authenticated;
revoke all on function public.admin_save_regular_matrix_tariffs(uuid,jsonb) from public,anon;
grant execute on function public.admin_save_regular_matrix_tariffs(uuid,jsonb) to authenticated;
revoke all on function public.admin_generate_regular_matrix_offers(uuid) from public,anon;
grant execute on function public.admin_generate_regular_matrix_offers(uuid) to authenticated;

