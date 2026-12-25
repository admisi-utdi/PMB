-- Persentase IPI/SPA dapat berbeda pada setiap angsuran.
-- Urutan elemen JSON adalah urutan angsuran; semester menentukan proyeksi semester 1.
alter table public.config_versions add column ipi_installments jsonb;

create function public.pmb_legacy_ipi_installments(p_percent numeric,p_semester_count integer)
returns jsonb language plpgsql immutable set search_path='' as $$
declare v_result jsonb:='[]'::jsonb; v_remaining numeric:=100; v_percent numeric;
  v_count integer; v_number integer:=0; v_piece numeric;
begin
  v_percent:=case when p_percent>0 and p_percent<=100 then p_percent else 25 end;
  v_count:=greatest(1,least(coalesce(p_semester_count,2),8));
  for i in 1..v_count loop
    exit when v_remaining<=0;
    v_piece:=least(v_percent,v_remaining);
    v_result:=v_result||jsonb_build_array(jsonb_build_object('percent',v_piece,'semester',1));
    v_remaining:=v_remaining-v_piece;
    v_number:=v_number+1;
  end loop;
  while v_remaining>0 loop
    v_piece:=case when v_number>=11 then v_remaining else least(v_percent,v_remaining) end;
    v_result:=v_result||jsonb_build_array(jsonb_build_object('percent',v_piece,'semester',2));
    v_remaining:=v_remaining-v_piece;
    v_number:=v_number+1;
  end loop;
  return v_result;
end;
$$;

update public.config_versions set ipi_installments=
  public.pmb_legacy_ipi_installments(first_installment_spa_percent,first_semester_spa_installments);
alter table public.config_versions alter column ipi_installments set not null;
alter table public.config_versions alter column ipi_installments set default
  '[{"percent":25,"semester":1},{"percent":25,"semester":1},{"percent":25,"semester":2},{"percent":25,"semester":2}]'::jsonb;

create function public.pmb_ipi_semester_amount(p_ipi_total bigint,p_schedule jsonb,p_semester integer)
returns bigint language sql immutable set search_path='' as $$
  select coalesce(sum(round(p_ipi_total * (item->>'percent')::numeric / 100)::bigint),0)::bigint
  from jsonb_array_elements(p_schedule) item
  where (item->>'semester')::integer=p_semester;
$$;

-- Tarif yang masih draft diselaraskan dengan jadwal versi; penawaran terbit tetap historis.
update public.regular_matrix_tariffs t
set first_installment_idr=case
      when t.ipi_total_idr is not null and t.spp_fixed_idr is not null
      then round(t.ipi_total_idr * (v.ipi_installments->0->>'percent')::numeric / 100)::bigint
        + t.spp_fixed_idr else null end,
    first_semester_total_idr=case
      when t.ipi_total_idr is not null and t.spp_fixed_idr is not null
        and t.spp_variable_per_sks_idr is not null and t.assumed_sks is not null
      then public.pmb_ipi_semester_amount(t.ipi_total_idr,v.ipi_installments,1)
        + t.spp_fixed_idr + t.spp_variable_per_sks_idr * t.assumed_sks else null end
from public.config_versions v
where v.id=t.config_version_id and v.status='draft';

update public.config_versions v set regular_matrix_revision=regular_matrix_revision+1
where status='draft' and exists
  (select 1 from public.regular_matrix_tariffs t where t.config_version_id=v.id);

drop function public.admin_set_regular_installment_policy(uuid,numeric,integer);
create function public.admin_set_ipi_installment_schedule(p_version_id uuid,p_schedule jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare v_item jsonb; v_percent numeric; v_semester integer; v_total numeric:=0;
  v_previous_semester integer:=1; v_first_semester_count integer:=0;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  if jsonb_typeof(p_schedule) is distinct from 'array' then
    raise exception 'Isi 1 sampai 12 angsuran IPI/SPA';
  end if;
  if jsonb_array_length(p_schedule) not between 1 and 12 then
    raise exception 'Isi 1 sampai 12 angsuran IPI/SPA';
  end if;
  for v_item in select value from jsonb_array_elements(p_schedule) loop
    if jsonb_typeof(v_item) is distinct from 'object'
      or jsonb_typeof(v_item->'percent') is distinct from 'number'
      or jsonb_typeof(v_item->'semester') is distinct from 'number' then
      raise exception 'Persentase dan semester angsuran harus berupa angka';
    end if;
    v_percent:=(v_item->>'percent')::numeric;
    if (v_item->>'semester') !~ '^[1-8]$' then
      raise exception 'Semester angsuran harus 1 sampai 8';
    end if;
    v_semester:=(v_item->>'semester')::integer;
    if v_percent<=0 or v_percent>100 or round(v_percent,2)<>v_percent
      or v_semester<v_previous_semester then
      raise exception 'Urutan semester atau persentase angsuran tidak valid';
    end if;
    if v_semester=1 then v_first_semester_count:=v_first_semester_count+1; end if;
    v_previous_semester:=v_semester;
    v_total:=v_total+v_percent;
  end loop;
  if v_first_semester_count=0 or v_total<>100 then
    raise exception 'Angsuran pertama harus semester 1 dan total persentase harus 100%%';
  end if;
  perform 1 from public.config_versions where id=p_version_id and status='draft' for update;
  if not found then raise exception 'Pilih versi draft'; end if;
  update public.config_versions set ipi_installments=p_schedule,
    regular_matrix_revision=regular_matrix_revision+1 where id=p_version_id;
  update public.regular_matrix_tariffs t
  set first_installment_idr=case when ipi_total_idr is not null and spp_fixed_idr is not null
        then round(ipi_total_idr * (p_schedule->0->>'percent')::numeric / 100)::bigint
          + spp_fixed_idr else null end,
      first_semester_total_idr=case when ipi_total_idr is not null and spp_fixed_idr is not null
        and spp_variable_per_sks_idr is not null and assumed_sks is not null
        then public.pmb_ipi_semester_amount(ipi_total_idr,p_schedule,1)
          + spp_fixed_idr + spp_variable_per_sks_idr * assumed_sks else null end
  where config_version_id=p_version_id;
end;
$$;

create or replace function public.admin_save_regular_matrix_tariffs(p_version_id uuid,p_rows jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare v_row record; v_count integer:=0; v_schedule jsonb;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  select ipi_installments into v_schedule from public.config_versions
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
        then round(v_row.ipi_total_idr*(v_schedule->0->>'percent')::numeric/100)::bigint
          +v_row.spp_fixed_idr else null end,
      case when v_row.ipi_total_idr is not null and v_row.spp_fixed_idr is not null
        and v_row.spp_variable_per_sks_idr is not null and v_row.assumed_sks is not null
        then public.pmb_ipi_semester_amount(v_row.ipi_total_idr,v_schedule,1)
          +v_row.spp_fixed_idr+v_row.spp_variable_per_sks_idr*v_row.assumed_sks else null end,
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

alter function public.admin_clone_published_version(text)
  rename to admin_clone_published_version_with_formula;
revoke all on function public.admin_clone_published_version_with_formula(text)
  from public,anon,authenticated;
create function public.admin_clone_published_version(p_label text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_source uuid; v_target uuid;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  select id into v_source from public.config_versions where status='published'
    order by published_at desc limit 1;
  v_target:=public.admin_clone_published_version_with_formula(p_label);
  if v_source is not null then
    update public.config_versions t set ipi_installments=s.ipi_installments
    from public.config_versions s where t.id=v_target and s.id=v_source;
  end if;
  return v_target;
end;
$$;

revoke all on function public.admin_set_ipi_installment_schedule(uuid,jsonb) from public,anon;
grant execute on function public.admin_set_ipi_installment_schedule(uuid,jsonb) to authenticated;
revoke all on function public.admin_clone_published_version(text) from public,anon;
grant execute on function public.admin_clone_published_version(text) to authenticated;
