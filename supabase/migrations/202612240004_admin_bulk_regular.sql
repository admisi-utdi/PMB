-- Satu tarif bersama untuk beberapa jalur S1 reguler dalam satu transaksi.
create function public.admin_create_regular_offers_bulk(
  p_version_id uuid, p_program_id text, p_pathway_ids text[], p_name_prefix text,
  p_learning_mode text, p_funding_type text, p_payment_mode text,
  p_starts_on date, p_ends_on date, p_terms text, p_components jsonb
)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_program public.programs%rowtype;
  v_pathway public.pathways%rowtype;
  v_count integer := 0;
  v_prefix text;
begin
  if not public.is_pmb_admin() then raise exception 'Tidak berwenang'; end if;
  select * into v_program from public.programs where id = p_program_id and visible;
  if not found or v_program.degree <> 'S1' then
    raise exception 'Formulir massal ini hanya untuk prodi S1 reguler';
  end if;
  if coalesce(cardinality(p_pathway_ids), 0) = 0 then
    raise exception 'Pilih sedikitnya satu jalur';
  end if;
  if (
    select count(distinct j.id) from public.pathways j
    where j.id = any(p_pathway_ids) and j.visible
      and j.kind in ('selection', 'other', 'partnership')
  ) <> cardinality(p_pathway_ids) then
    raise exception 'Ada jalur ganda atau jalur yang tidak sesuai dengan S1 reguler';
  end if;
  if p_funding_type = 'kipk' and p_learning_mode <> 'offline' then
    raise exception 'KIP Kuliah hanya untuk kelas reguler tatap muka';
  end if;
  v_prefix := coalesce(nullif(trim(p_name_prefix), ''), v_program.name || ' Reguler');
  for v_pathway in
    select * from public.pathways where id = any(p_pathway_ids) order by name
  loop
    perform public.admin_create_offer(
      p_version_id, p_program_id, v_pathway.id, v_prefix || ' - ' || v_pathway.name,
      p_learning_mode, 'regular', 'none', p_funding_type, p_payment_mode,
      p_starts_on, p_ends_on, p_terms, p_components
    );
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.admin_create_regular_offers_bulk(
  uuid, text, text[], text, text, text, text, date, date, text, jsonb
) from public, anon;
grant execute on function public.admin_create_regular_offers_bulk(
  uuid, text, text[], text, text, text, text, date, date, text, jsonb
) to authenticated;

