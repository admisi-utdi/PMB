-- Rumus angsuran dan estimasi semester pertama disimpan per versi PMB.
-- SPA pada kebijakan operasional dipetakan ke kolom IPI total pada matriks.
alter table public.config_versions
  add column first_installment_spa_percent numeric(5,2) not null default 25
    check (first_installment_spa_percent between 0 and 100),
  add column first_semester_spa_installments integer not null default 2
    check (first_semester_spa_installments between 1 and 8),
  add constraint pmb_semester_spa_within_total
    check (first_installment_spa_percent * first_semester_spa_installments <= 100);

-- Baris draft lama dihitung ulang; penawaran yang sudah terbit tidak diubah.
update public.regular_matrix_tariffs t
set first_installment_idr = case
      when t.ipi_total_idr is not null and t.spp_fixed_idr is not null
      then round(t.ipi_total_idr * v.first_installment_spa_percent / 100)::bigint + t.spp_fixed_idr
      else null end,
    first_semester_total_idr = case
      when t.ipi_total_idr is not null and t.spp_fixed_idr is not null
        and t.spp_variable_per_sks_idr is not null and t.assumed_sks is not null
      then round(t.ipi_total_idr * v.first_installment_spa_percent / 100)::bigint
        * v.first_semester_spa_installments
        + t.spp_fixed_idr + t.spp_variable_per_sks_idr * t.assumed_sks
      else null end
from public.config_versions v
where v.id=t.config_version_id and v.status='draft';

update public.config_versions v set regular_matrix_revision=regular_matrix_revision+1
where status='draft' and exists
  (select 1 from public.regular_matrix_tariffs t where t.config_version_id=v.id);

create function public.admin_set_regular_installment_policy(
  p_version_id uuid, p_first_percent numeric, p_semester_count integer
)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  if p_first_percent is null or p_semester_count is null
    or p_first_percent < 0 or p_first_percent > 100
    or p_semester_count < 1 or p_semester_count > 8
    or p_first_percent * p_semester_count > 100 then
    raise exception 'Persentase SPA tidak valid';
  end if;
  perform 1 from public.config_versions where id=p_version_id and status='draft' for update;
  if not found then raise exception 'Pilih versi draft'; end if;
  update public.config_versions set
    first_installment_spa_percent=p_first_percent,
    first_semester_spa_installments=p_semester_count,
    regular_matrix_revision=regular_matrix_revision+1
  where id=p_version_id;
  update public.regular_matrix_tariffs t
  set first_installment_idr=case
        when ipi_total_idr is not null and spp_fixed_idr is not null
        then round(ipi_total_idr * p_first_percent / 100)::bigint + spp_fixed_idr
        else null end,
      first_semester_total_idr=case
        when ipi_total_idr is not null and spp_fixed_idr is not null
          and spp_variable_per_sks_idr is not null and assumed_sks is not null
        then round(ipi_total_idr * p_first_percent / 100)::bigint * p_semester_count
          + spp_fixed_idr + spp_variable_per_sks_idr * assumed_sks
        else null end
  where config_version_id=p_version_id;
end;
$$;

create or replace function public.admin_save_regular_matrix_tariffs(p_version_id uuid,p_rows jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare v_row record; v_count integer:=0; v_first numeric; v_semester_count integer;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  select first_installment_spa_percent,first_semester_spa_installments
    into v_first,v_semester_count from public.config_versions
    where id=p_version_id and status='draft' for update;
  if not found then raise exception 'Pilih versi draft'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'Data tarif tidak valid'; end if;
  for v_row in select * from jsonb_to_recordset(p_rows) as x(
    program_id text,learning_mode text,payment_mode text,
    ipi_total_idr bigint,spp_fixed_idr bigint,spp_variable_per_sks_idr bigint,
    assumed_sks integer,registration_fee_idr bigint,
    starts_on date,ends_on date,terms text
  ) loop
    if not exists(select 1 from public.programs where id=v_row.program_id and degree='S1' and visible)
      or v_row.learning_mode not in ('offline','smart_learning','hybrid')
      or v_row.payment_mode not in ('monthly','semester','full') then
      raise exception 'Baris tarif Reguler tidak valid';
    end if;
    insert into public.regular_matrix_tariffs(
      config_version_id,program_id,learning_mode,payment_mode,
      ipi_total_idr,spp_fixed_idr,spp_variable_per_sks_idr,assumed_sks,
      registration_fee_idr,first_installment_idr,first_semester_total_idr,
      starts_on,ends_on,terms
    ) values (
      p_version_id,v_row.program_id,v_row.learning_mode,v_row.payment_mode,
      v_row.ipi_total_idr,v_row.spp_fixed_idr,v_row.spp_variable_per_sks_idr,
      v_row.assumed_sks,v_row.registration_fee_idr,
      case when v_row.ipi_total_idr is not null and v_row.spp_fixed_idr is not null
        then round(v_row.ipi_total_idr*v_first/100)::bigint+v_row.spp_fixed_idr else null end,
      case when v_row.ipi_total_idr is not null and v_row.spp_fixed_idr is not null
        and v_row.spp_variable_per_sks_idr is not null and v_row.assumed_sks is not null
        then round(v_row.ipi_total_idr*v_first/100)::bigint*v_semester_count+v_row.spp_fixed_idr
          +v_row.spp_variable_per_sks_idr*v_row.assumed_sks else null end,
      v_row.starts_on,v_row.ends_on,coalesce(v_row.terms,'')
    ) on conflict (config_version_id,program_id,learning_mode,payment_mode)
    do update set ipi_total_idr=excluded.ipi_total_idr,spp_fixed_idr=excluded.spp_fixed_idr,
      spp_variable_per_sks_idr=excluded.spp_variable_per_sks_idr,
      assumed_sks=excluded.assumed_sks,registration_fee_idr=excluded.registration_fee_idr,
      first_installment_idr=excluded.first_installment_idr,
      first_semester_total_idr=excluded.first_semester_total_idr,
      starts_on=excluded.starts_on,ends_on=excluded.ends_on,terms=excluded.terms;
    v_count:=v_count+1;
  end loop;
  if v_count>0 then update public.config_versions
    set regular_matrix_revision=regular_matrix_revision+1 where id=p_version_id; end if;
  return v_count;
end;
$$;

-- Salinan versi terbit mewarisi kebijakan persentase, lalu admin dapat mengubahnya.
alter function public.admin_clone_published_version(text)
  rename to admin_clone_published_version_with_taxonomy;
revoke all on function public.admin_clone_published_version_with_taxonomy(text)
  from public,anon,authenticated;
create function public.admin_clone_published_version(p_label text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_source uuid; v_target uuid;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  select id into v_source from public.config_versions where status='published'
    order by published_at desc limit 1;
  v_target:=public.admin_clone_published_version_with_taxonomy(p_label);
  if v_source is not null then
    update public.config_versions t set
      first_installment_spa_percent=s.first_installment_spa_percent,
      first_semester_spa_installments=s.first_semester_spa_installments
    from public.config_versions s where t.id=v_target and s.id=v_source;
  end if;
  return v_target;
end;
$$;

revoke all on function public.admin_set_regular_installment_policy(uuid,numeric,integer) from public,anon;
grant execute on function public.admin_set_regular_installment_policy(uuid,numeric,integer) to authenticated;
revoke all on function public.admin_clone_published_version(text) from public,anon;
grant execute on function public.admin_clone_published_version(text) to authenticated;
