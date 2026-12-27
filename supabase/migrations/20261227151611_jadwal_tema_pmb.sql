begin;
set local lock_timeout = '5s';

create function public.validasi_jadwal_tema_pmb(p_jadwal jsonb)
returns boolean language plpgsql immutable security invoker set search_path = '' as $$
declare
  item jsonb;
  tahunan boolean;
  mulai text;
  selesai text;
begin
  if jsonb_typeof(p_jadwal) is distinct from 'array' then return false; end if;
  if jsonb_array_length(p_jadwal) > 50 then return false; end if;
  for item in select value from jsonb_array_elements(p_jadwal) loop
    if jsonb_typeof(item) is distinct from 'object'
      or coalesce(item->>'tema','') not in ('utdi','hut-ri','ramadan','dies-natalis','akhir-tahun','nordic-blue','fresh-digital','festive-lilac')
      or jsonb_typeof(item->'tahunan') is distinct from 'boolean'
      or jsonb_typeof(item->'mulai') is distinct from 'string'
      or jsonb_typeof(item->'selesai') is distinct from 'string' then return false;
    end if;
    tahunan := (item->>'tahunan')::boolean;
    mulai := item->>'mulai';
    selesai := item->>'selesai';
    if tahunan then
      if mulai !~ '^[0-9]{2}-[0-9]{2}$' or selesai !~ '^[0-9]{2}-[0-9]{2}$' then return false; end if;
      mulai := '2000-' || mulai;
      selesai := '2000-' || selesai;
    else
      if mulai !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or selesai !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        or mulai > selesai then return false;
      end if;
    end if;
    perform mulai::date, selesai::date;
  end loop;
  return true;
exception when datetime_field_overflow or invalid_datetime_format then
  return false;
end;
$$;

revoke all on function public.validasi_jadwal_tema_pmb(jsonb) from public;
grant execute on function public.validasi_jadwal_tema_pmb(jsonb) to authenticated, service_role;

alter table public.tema_landing
  add column jadwal jsonb not null default '[
    {"tema":"hut-ri","mulai":"08-01","selesai":"08-31","tahunan":true},
    {"tema":"akhir-tahun","mulai":"12-15","selesai":"01-07","tahunan":true}
  ]'::jsonb,
  add constraint tema_landing_jadwal_check check (public.validasi_jadwal_tema_pmb(jadwal));

grant update(jadwal) on public.tema_landing to authenticated;

create function public.pilih_tema_terjadwal_pmb(p_jadwal jsonb,p_tanggal date)
returns text language sql stable security invoker set search_path = '' as $$
  with tanggal as (
    select to_char(p_tanggal,'YYYY-MM-DD') as iso, to_char(p_tanggal,'MM-DD') as hari
  )
  select coalesce((
    select entry->>'tema'
    from jsonb_array_elements(p_jadwal) with ordinality as j(entry,urutan)
    cross join tanggal
    where case when (entry->>'tahunan')::boolean then
      case when (entry->>'mulai') <= (entry->>'selesai')
        then hari between (entry->>'mulai') and (entry->>'selesai')
        else hari >= (entry->>'mulai') or hari <= (entry->>'selesai') end
      else iso between (entry->>'mulai') and (entry->>'selesai') end
    order by (entry->>'tahunan')::boolean, urutan
    limit 1
  ), 'utdi');
$$;

revoke all on function public.pilih_tema_terjadwal_pmb(jsonb,date) from public;
grant execute on function public.pilih_tema_terjadwal_pmb(jsonb,date) to anon, authenticated;

create function public.tema_tampilan_pmb()
returns jsonb language sql stable security invoker set search_path = '' as $$
  with pilihan as (
    select tema, public.pilih_tema_terjadwal_pmb(jadwal,(now() at time zone 'Asia/Jakarta')::date) as otomatis
    from public.tema_landing where id=1
  )
  select jsonb_build_object(
    'tema',case when tema='otomatis' then otomatis when tema='nordic-blue-luxury' then 'nordic-blue' else tema end,
    'otomatis',otomatis
  ) from pilihan;
$$;

revoke all on function public.tema_tampilan_pmb() from public;
grant execute on function public.tema_tampilan_pmb() to anon, authenticated;
commit;
