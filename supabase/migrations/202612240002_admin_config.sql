-- Operasi konfigurasi draft dan terbit; seluruh mutasi memeriksa peran admin.
create function public.admin_create_config_version(p_label text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  if length(trim(coalesce(p_label, ''))) < 3 then raise exception 'Nama versi terlalu singkat'; end if;
  insert into public.config_versions(label) values (trim(p_label)) returning id into v_id;
  return v_id;
end;
$$;

create function public.admin_create_offer(
  p_version_id uuid, p_program_id text, p_pathway_id text, p_name text,
  p_learning_mode text, p_class_type text, p_rpl_variant text, p_funding_type text,
  p_payment_mode text, p_starts_on date, p_ends_on date, p_terms text, p_components jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_offer_id uuid;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  if not exists (select 1 from public.config_versions where id = p_version_id and status = 'draft') then
    raise exception 'Versi draft tidak ditemukan';
  end if;
  if length(trim(coalesce(p_name, ''))) < 3 then raise exception 'Nama skema terlalu singkat'; end if;
  if p_starts_on > p_ends_on then raise exception 'Rentang tanggal tidak valid'; end if;
  if jsonb_typeof(p_components) is distinct from 'array' then raise exception 'Komponen biaya tidak valid'; end if;
  if not exists (select 1 from jsonb_array_elements(p_components) c where c->>'charge_at' = 'registration')
    or not exists (select 1 from jsonb_array_elements(p_components) c where c->>'charge_at' = 'first_installment') then
    raise exception 'Biaya daftar dan angsuran pertama wajib ada';
  end if;
  insert into public.offers(config_version_id, program_id, pathway_id, name, learning_mode,
    class_type, rpl_variant, funding_type, payment_mode, starts_on, ends_on, terms)
  values (p_version_id, p_program_id, p_pathway_id, trim(p_name), p_learning_mode,
    p_class_type, p_rpl_variant, p_funding_type, p_payment_mode,
    p_starts_on, p_ends_on, coalesce(p_terms, '')) returning id into v_offer_id;
  insert into public.offer_fee_components(offer_id, code, label, amount_idr, charge_at,
    semester_multiplier, sort_order)
  select v_offer_id, c.code, c.label, c.amount_idr, c.charge_at,
    coalesce(c.semester_multiplier, 1), coalesce(c.sort_order, 0)
  from jsonb_to_recordset(p_components) as c(code text, label text, amount_idr bigint,
    charge_at text, semester_multiplier numeric, sort_order integer);
  return v_offer_id;
end;
$$;

create function public.admin_clone_published_version(p_label text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_source uuid;
  v_target uuid;
  v_wave public.waves%rowtype;
  v_offer public.offers%rowtype;
  v_new_wave_id uuid;
  v_new_offer_id uuid;
  v_wave_map jsonb := '{}'::jsonb;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  if length(trim(coalesce(p_label, ''))) < 3 then raise exception 'Nama versi terlalu singkat'; end if;
  select id into v_source from public.config_versions where status = 'published' order by published_at desc limit 1;
  insert into public.config_versions(label) values (trim(p_label)) returning id into v_target;
  if v_source is null then return v_target; end if;
  for v_wave in select * from public.waves where config_version_id = v_source loop
    insert into public.waves(config_version_id, name, starts_on, ends_on, visible)
    values (v_target, v_wave.name, v_wave.starts_on, v_wave.ends_on, v_wave.visible)
    returning id into v_new_wave_id;
    v_wave_map := v_wave_map || jsonb_build_object(v_wave.id::text, v_new_wave_id::text);
  end loop;
  for v_offer in select * from public.offers where config_version_id = v_source loop
    insert into public.offers(config_version_id, program_id, pathway_id, wave_id,
      name, learning_mode, class_type, rpl_variant, funding_type,
      payment_mode, starts_on, ends_on, visible, terms)
    values (v_target, v_offer.program_id, v_offer.pathway_id,
      case when v_offer.wave_id is null then null else (v_wave_map->>v_offer.wave_id::text)::uuid end,
      v_offer.name, v_offer.learning_mode, v_offer.class_type, v_offer.rpl_variant,
      v_offer.funding_type, v_offer.payment_mode,
      v_offer.starts_on, v_offer.ends_on, v_offer.visible, v_offer.terms)
    returning id into v_new_offer_id;
    insert into public.offer_fee_components(offer_id, code, label, amount_idr,
      charge_at, semester_multiplier, sort_order)
    select v_new_offer_id, code, label, amount_idr, charge_at, semester_multiplier, sort_order
    from public.offer_fee_components where offer_id = v_offer.id;
  end loop;
  return v_target;
end;
$$;

create function public.admin_delete_draft_offer(p_offer_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  if not exists (
    select 1 from public.offers o join public.config_versions v on v.id = o.config_version_id
    where o.id = p_offer_id and v.status = 'draft'
  ) then raise exception 'Hanya skema pada versi draft yang dapat dihapus'; end if;
  delete from public.offers where id = p_offer_id;
end;
$$;

create function public.admin_publish_config_version(p_version_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_offer_count integer;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  perform 1 from public.config_versions where id = p_version_id and status = 'draft' for update;
  if not found then raise exception 'Versi draft tidak ditemukan'; end if;
  select count(*) into v_offer_count from public.offers where config_version_id = p_version_id and visible;
  if v_offer_count = 0 then raise exception 'Versi belum memiliki skema aktif'; end if;
  if exists (
    select 1 from public.offers o where o.config_version_id = p_version_id and o.visible
      and (not exists (select 1 from public.offer_fee_components c where c.offer_id = o.id and c.charge_at = 'registration')
        or not exists (select 1 from public.offer_fee_components c where c.offer_id = o.id and c.charge_at = 'first_installment'))
  ) then raise exception 'Ada skema tanpa biaya wajib'; end if;
  if exists (
    select 1 from public.offers o join public.pathways j on j.id = o.pathway_id
    where o.config_version_id = p_version_id and o.visible
      and (j.kind in ('scholarship', 'employee')
        or (j.kind = 'rpl' and o.rpl_variant = 'none')
        or (j.kind <> 'rpl' and o.rpl_variant <> 'none'))
  ) then raise exception 'Pisahkan jalur, kelas, RPL, dan pembiayaan pada skema'; end if;
  if exists (
    select 1 from public.offers o join public.programs p on p.id = o.program_id
    where o.config_version_id = p_version_id and o.visible and o.funding_type = 'kipk'
      and (p.degree <> 'S1' or o.learning_mode <> 'offline'
        or o.class_type <> 'regular' or o.rpl_variant <> 'none')
  ) then raise exception 'KIPK hanya untuk S1, tatap muka, kelas reguler, non-RPL'; end if;
  if exists (
    select 1 from public.offers a join public.offers b on a.id < b.id
      and a.config_version_id = b.config_version_id and a.program_id = b.program_id
      and a.pathway_id = b.pathway_id and a.learning_mode = b.learning_mode
      and a.class_type = b.class_type and a.rpl_variant = b.rpl_variant
      and a.funding_type = b.funding_type
      and a.payment_mode = b.payment_mode and a.starts_on <= b.ends_on and b.starts_on <= a.ends_on
      where a.config_version_id = p_version_id and a.visible and b.visible
  ) then raise exception 'Skema yang sama memiliki masa berlaku tumpang tindih'; end if;
  update public.config_versions set status = 'archived' where status = 'published';
  update public.config_versions set status = 'published', published_at = now(),
    published_by = (select auth.uid()) where id = p_version_id;
end;
$$;

revoke all on function public.admin_create_config_version(text) from public, anon;
grant execute on function public.admin_create_config_version(text) to authenticated;
revoke all on function public.admin_clone_published_version(text) from public, anon;
grant execute on function public.admin_clone_published_version(text) to authenticated;
revoke all on function public.admin_delete_draft_offer(uuid) from public, anon;
grant execute on function public.admin_delete_draft_offer(uuid) to authenticated;
revoke all on function public.admin_create_offer(uuid, text, text, text, text, text, text, text, text, date, date, text, jsonb) from public, anon;
grant execute on function public.admin_create_offer(uuid, text, text, text, text, text, text, text, text, date, date, text, jsonb) to authenticated;
revoke all on function public.admin_publish_config_version(uuid) from public, anon;
grant execute on function public.admin_publish_config_version(uuid) to authenticated;
