-- RPL dan S2 mensyaratkan kelulusan sebelum pendaftaran awal dikirim.
alter table public.data_awal_pendaftaran
  add constraint data_awal_rpl_sudah_lulus
  check (jalur_masuk <> 'rpl' or status_kelulusan = 'sudah_lulus');

create function public.validasi_kelulusan_pendaftaran_awal()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_jenjang text;
begin
  select ps.jenjang into v_jenjang
  from public.pendaftaran p
  join public.program_studi ps on ps.kode = p.kode_prodi
  where p.id = new.pendaftaran_id;
  if v_jenjang = 'S2' and new.status_kelulusan <> 'sudah_lulus' then
    raise exception 'Pendaftar S2 harus sudah lulus';
  end if;
  return new;
end $$;

create trigger validasi_kelulusan_pendaftaran_awal
before insert or update of pendaftaran_id, status_kelulusan
on public.data_awal_pendaftaran
for each row execute function public.validasi_kelulusan_pendaftaran_awal();
