-- Selama tes belum dibuka, tolak pendaftaran baru yang memilih tes.
-- Riwayat dan koreksi pendaftaran yang sudah tersimpan tetap dapat diproses.
create function public.tolak_tes_belum_dibuka_pmb()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Tes Seleksi belum dibuka. Pilih dasar seleksi lain.' using errcode = '23514';
end;
$$;

revoke execute on function public.tolak_tes_belum_dibuka_pmb() from public, anon, authenticated;

create trigger cegah_tes_belum_dibuka_pmb
before insert on public.pendaftaran
for each row
when (new.dasar_seleksi = 'tes')
execute function public.tolak_tes_belum_dibuka_pmb();
