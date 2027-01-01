begin;
set local lock_timeout = '5s';
-- Only extend accepted IDs; never update the selected theme or saved schedule.
alter table public.tema_landing drop constraint tema_landing_tema_check,
 add constraint tema_landing_tema_check check (tema in ('utdi','hut-ri','ramadan','dies-natalis','akhir-tahun','nordic-blue','fresh-digital','otomatis','festive-lilac','heritage-clay','crimson-candy','aqua-splash-coral','burgundy-lime'));

create or replace function public.validasi_jadwal_tema_pmb(p_jadwal jsonb)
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
      or coalesce(item->>'tema','') not in ('utdi','hut-ri','ramadan','dies-natalis','akhir-tahun','nordic-blue','fresh-digital','festive-lilac','heritage-clay','crimson-candy','aqua-splash-coral','burgundy-lime')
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

commit;
