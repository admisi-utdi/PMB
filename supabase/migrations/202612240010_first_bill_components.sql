-- Komponen tagihan kuliah pertama dipilih per baris tarif, bukan disamakan
-- dengan seluruh biaya semester pertama. Versi terbit tetap historis.
alter table public.regular_matrix_tariffs
  add column first_bill_components text[] not null default array['ipi_first','spp_fixed']::text[];
alter table public.regular_matrix_tariffs
  add constraint regular_first_bill_components_valid check (
    cardinality(first_bill_components) between 1 and 3
    and first_bill_components <@ array['ipi_first','spp_fixed','spp_variable']::text[]
  );

create function public.pmb_first_bill_amount(
  p_ipi bigint,p_fixed bigint,p_variable bigint,p_sks integer,
  p_schedule jsonb,p_components text[]
) returns bigint language sql immutable set search_path='' as $$
  select case when p_ipi is null or p_fixed is null or p_variable is null
    or p_sks is null or p_schedule is null or p_components is null then null
    else (case when 'ipi_first'=any(p_components)
      then round(p_ipi*(p_schedule->0->>'percent')::numeric/100)::bigint else 0 end)
      +(case when 'spp_fixed'=any(p_components) then p_fixed else 0 end)
      +(case when 'spp_variable'=any(p_components) then p_variable*p_sks else 0 end)
    end;
$$;

-- RPC lama memvalidasi jadwal dan mengubah revisi. Hitung ulang tagihan pertama
-- setelahnya sesuai pilihan komponen pada tiap baris tarif.
alter function public.admin_set_ipi_installment_schedule(uuid,jsonb)
  rename to admin_set_ipi_installment_schedule_base;
revoke all on function public.admin_set_ipi_installment_schedule_base(uuid,jsonb)
  from public,anon,authenticated;
create function public.admin_set_ipi_installment_schedule(p_version_id uuid,p_schedule jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  perform public.admin_set_ipi_installment_schedule_base(p_version_id,p_schedule);
  update public.regular_matrix_tariffs t set first_installment_idr=
    public.pmb_first_bill_amount(ipi_total_idr,spp_fixed_idr,
      spp_variable_per_sks_idr,assumed_sks,p_schedule,first_bill_components)
  where config_version_id=p_version_id;
end;
$$;

create or replace function public.admin_save_regular_matrix_tariffs(p_version_id uuid,p_rows jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare v_row record; v_count integer:=0; v_schedule jsonb; v_components text[];
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  select ipi_installments into v_schedule from public.config_versions
    where id=p_version_id and status='draft' for update;
  if not found then raise exception 'Pilih versi draft'; end if;
  if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'Data tarif tidak valid'; end if;
  for v_row in select * from jsonb_to_recordset(p_rows) as x(
    program_id text,learning_mode text,payment_mode text,
    ipi_total_idr bigint,spp_fixed_idr bigint,spp_variable_per_sks_idr bigint,
    assumed_sks integer,registration_fee_idr bigint,first_bill_components text[],
    starts_on date,ends_on date,terms text
  ) loop
    if not exists(select 1 from public.programs where id=v_row.program_id and degree='S1' and visible)
      or v_row.learning_mode not in ('offline','smart_learning','hybrid')
      or v_row.payment_mode not in ('monthly','semester','full') then
      raise exception 'Baris tarif Reguler tidak valid';
    end if;
    v_components:=coalesce(v_row.first_bill_components,array['ipi_first','spp_fixed']::text[]);
    if cardinality(v_components) not between 1 and 3
      or not v_components <@ array['ipi_first','spp_fixed','spp_variable']::text[]
      or cardinality(v_components)<>(select count(distinct x) from unnest(v_components) x) then
      raise exception 'Pilih komponen tagihan pertama yang valid';
    end if;
    insert into public.regular_matrix_tariffs(
      config_version_id,program_id,learning_mode,payment_mode,
      ipi_total_idr,spp_fixed_idr,spp_variable_per_sks_idr,assumed_sks,
      registration_fee_idr,first_installment_idr,first_semester_total_idr,
      starts_on,ends_on,terms,first_bill_components
    ) values (
      p_version_id,v_row.program_id,v_row.learning_mode,v_row.payment_mode,
      v_row.ipi_total_idr,v_row.spp_fixed_idr,v_row.spp_variable_per_sks_idr,
      v_row.assumed_sks,v_row.registration_fee_idr,
      public.pmb_first_bill_amount(v_row.ipi_total_idr,v_row.spp_fixed_idr,
        v_row.spp_variable_per_sks_idr,v_row.assumed_sks,v_schedule,v_components),
      case when v_row.ipi_total_idr is not null and v_row.spp_fixed_idr is not null
        and v_row.spp_variable_per_sks_idr is not null and v_row.assumed_sks is not null
        then public.pmb_ipi_semester_amount(v_row.ipi_total_idr,v_schedule,1)
          +v_row.spp_fixed_idr+v_row.spp_variable_per_sks_idr*v_row.assumed_sks else null end,
      v_row.starts_on,v_row.ends_on,coalesce(v_row.terms,''),v_components
    ) on conflict (config_version_id,program_id,learning_mode,payment_mode)
    do update set ipi_total_idr=excluded.ipi_total_idr,spp_fixed_idr=excluded.spp_fixed_idr,
      spp_variable_per_sks_idr=excluded.spp_variable_per_sks_idr,
      assumed_sks=excluded.assumed_sks,registration_fee_idr=excluded.registration_fee_idr,
      first_installment_idr=excluded.first_installment_idr,
      first_semester_total_idr=excluded.first_semester_total_idr,
      starts_on=excluded.starts_on,ends_on=excluded.ends_on,terms=excluded.terms,
      first_bill_components=excluded.first_bill_components;
    v_count:=v_count+1;
  end loop;
  if v_count>0 then update public.config_versions
    set regular_matrix_revision=regular_matrix_revision+1 where id=p_version_id; end if;
  return v_count;
end;
$$;

-- Salinan versi terbit mewarisi pilihan komponen per baris.
alter function public.admin_clone_published_version(text)
  rename to admin_clone_published_version_with_schedule;
revoke all on function public.admin_clone_published_version_with_schedule(text)
  from public,anon,authenticated;
create function public.admin_clone_published_version(p_label text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_source uuid; v_target uuid;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  select id into v_source from public.config_versions where status='published'
    order by published_at desc limit 1;
  v_target:=public.admin_clone_published_version_with_schedule(p_label);
  if v_source is not null then
    update public.regular_matrix_tariffs t set first_bill_components=s.first_bill_components
    from public.regular_matrix_tariffs s
    where t.config_version_id=v_target and s.config_version_id=v_source
      and t.program_id=s.program_id and t.learning_mode=s.learning_mode
      and t.payment_mode=s.payment_mode;
  end if;
  return v_target;
end;
$$;

-- Rincian diambil dari matriks terbit tanpa mengubah penawaran historis.
create function public.pmb_regular_fee_breakdown(p_offer_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_tariff public.regular_matrix_tariffs%rowtype; v_schedule jsonb;
  v_item jsonb; v_position bigint; v_amount bigint; v_items jsonb:='[]'::jsonb;
  v_first bigint:=0; v_semester bigint:=0; v_stage text;
begin
  select t.* into v_tariff
  from public.offers o join public.regular_matrix_tariffs t
    on t.config_version_id=o.config_version_id and t.program_id=o.program_id
      and t.learning_mode=o.learning_mode and t.payment_mode=o.payment_mode
  join public.config_versions v on v.id=o.config_version_id
  where o.id=p_offer_id and o.source='regular_matrix' and v.status='published';
  if not found then return null; end if;
  select ipi_installments into v_schedule from public.config_versions
    where id=v_tariff.config_version_id;
  for v_item,v_position in select value,ordinality
    from jsonb_array_elements(v_schedule) with ordinality as x(value,ordinality)
    where (value->>'semester')::integer=1 loop
    v_amount:=round(v_tariff.ipi_total_idr*(v_item->>'percent')::numeric/100)::bigint;
    v_stage:=case when v_position=1 and 'ipi_first'=any(v_tariff.first_bill_components)
      then 'first_installment' else 'later' end;
    v_items:=v_items||jsonb_build_array(jsonb_build_object(
      'code','ipi_'||v_position,'label','IPI/SPA angsuran '||v_position,
      'amount_idr',v_amount,'charge_at',v_stage,'percent',(v_item->>'percent')::numeric));
    v_semester:=v_semester+v_amount;
    if v_stage='first_installment' then v_first:=v_first+v_amount; end if;
  end loop;
  v_amount:=v_tariff.spp_fixed_idr;
  v_stage:=case when 'spp_fixed'=any(v_tariff.first_bill_components)
    then 'first_installment' else 'later' end;
  v_items:=v_items||jsonb_build_array(jsonb_build_object(
    'code','spp_fixed','label','SPP tetap semester 1','amount_idr',v_amount,'charge_at',v_stage));
  v_semester:=v_semester+v_amount;
  if v_stage='first_installment' then v_first:=v_first+v_amount; end if;
  v_amount:=v_tariff.spp_variable_per_sks_idr*v_tariff.assumed_sks;
  v_stage:=case when 'spp_variable'=any(v_tariff.first_bill_components)
    then 'first_installment' else 'later' end;
  v_items:=v_items||jsonb_build_array(jsonb_build_object(
    'code','spp_variable','label','SPP variabel ('||v_tariff.assumed_sks||' SKS × Rp'
      ||to_char(v_tariff.spp_variable_per_sks_idr,'FM999G999G999G999')||')',
    'amount_idr',v_amount,'charge_at',v_stage));
  v_semester:=v_semester+v_amount;
  if v_stage='first_installment' then v_first:=v_first+v_amount; end if;
  return jsonb_build_object('items',v_items,'first_installment_idr',v_first,
    'first_semester_idr',v_semester);
end;
$$;

alter function public.quote_pmb_offer(uuid) rename to quote_pmb_offer_base;
revoke all on function public.quote_pmb_offer_base(uuid) from public,anon,authenticated;
create function public.quote_pmb_offer(p_offer_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_quote jsonb; v_breakdown jsonb;
begin
  v_quote:=public.quote_pmb_offer_base(p_offer_id);
  if v_quote is null then return null; end if;
  v_breakdown:=public.pmb_regular_fee_breakdown(p_offer_id);
  if v_breakdown is not null
    and (v_quote->>'first_installment_idr')::bigint=(v_breakdown->>'first_installment_idr')::bigint
    and (v_quote->>'first_semester_idr')::bigint=(v_breakdown->>'first_semester_idr')::bigint then
    return v_quote||jsonb_build_object('breakdown',v_breakdown->'items');
  end if;
  return v_quote;
end;
$$;

revoke all on function public.pmb_regular_fee_breakdown(uuid) from public,anon,authenticated;
revoke all on function public.pmb_first_bill_amount(bigint,bigint,bigint,integer,jsonb,text[]) from public,anon;
revoke all on function public.admin_set_ipi_installment_schedule(uuid,jsonb) from public,anon;
grant execute on function public.admin_set_ipi_installment_schedule(uuid,jsonb) to authenticated;
revoke all on function public.admin_clone_published_version(text) from public,anon;
grant execute on function public.admin_clone_published_version(text) to authenticated;
revoke all on function public.quote_pmb_offer(uuid) from public;
grant execute on function public.quote_pmb_offer(uuid) to anon,authenticated;
