-- Batasi jumlah permintaan pembuatan akun ketika OTP juga dikirim melalui WhatsApp berbayar.
create table if not exists public.kuota_otp_pmb (
  kunci text primary key,
  mulai_pada timestamptz not null default now(),
  jumlah integer not null default 0
);
alter table public.kuota_otp_pmb enable row level security;
revoke all on public.kuota_otp_pmb from public, anon, authenticated;

create or replace function public.ambil_kuota_otp_pmb(p_kunci text, p_batas integer, p_detik integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_jumlah integer;
begin
  if length(p_kunci) < 8 or length(p_kunci) > 100
     or p_batas < 1 or p_batas > 100 or p_detik < 60 or p_detik > 86400 then
    raise exception 'Parameter kuota tidak valid';
  end if;
  insert into public.kuota_otp_pmb(kunci, mulai_pada, jumlah)
  values (p_kunci, now(), 1)
  on conflict (kunci) do update
    set mulai_pada = case when public.kuota_otp_pmb.mulai_pada <= now() - make_interval(secs => p_detik)
                          then now() else public.kuota_otp_pmb.mulai_pada end,
        jumlah = case when public.kuota_otp_pmb.mulai_pada <= now() - make_interval(secs => p_detik)
                      then 1 else public.kuota_otp_pmb.jumlah + 1 end
    where public.kuota_otp_pmb.mulai_pada <= now() - make_interval(secs => p_detik)
       or public.kuota_otp_pmb.jumlah < p_batas
  returning jumlah into v_jumlah;
  return v_jumlah is not null;
end $$;
revoke all on function public.ambil_kuota_otp_pmb(text, integer, integer) from public, anon, authenticated;
grant execute on function public.ambil_kuota_otp_pmb(text, integer, integer) to service_role;
