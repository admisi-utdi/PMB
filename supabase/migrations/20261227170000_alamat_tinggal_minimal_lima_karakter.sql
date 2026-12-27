-- Alamat singkat tetap sah sepanjang berisi sedikitnya lima karakter.
do $$
declare
  definition text;
  old_rule constant text := 'length(trim(coalesce(p_data->>''alamat_tinggal'',''''))) < 8';
  new_rule constant text := 'length(trim(coalesce(p_data->>''alamat_tinggal'',''''))) < 5';
begin
  select pg_get_functiondef(p.oid) into definition
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname = 'kirim_pendaftaran_tahap2'
    and pg_get_function_identity_arguments(p.oid) = 'p_data jsonb, p_harga jsonb';

  if definition is null then
    raise exception 'Aturan alamat pada fungsi pendaftaran tidak ditemukan';
  end if;

  if position(old_rule in definition) > 0 then
    execute replace(definition, old_rule, new_rule);
  elsif position(new_rule in definition) = 0 then
    raise exception 'Aturan alamat pada fungsi pendaftaran berubah';
  end if;
end $$;
