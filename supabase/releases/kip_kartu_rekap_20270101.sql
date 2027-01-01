-- Rekap seluruh pendaftar KIP PMB per tahun, terpisah dari pagination/pencarian.
create or replace function public.kip_kartu_rekap(p_tahun integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;
begin
 if auth.uid() is null or public.admin_pmb() is not true then raise exception 'Hanya Admin PMB aktif.' using errcode='42501'; end if;
 with baris as (
  select case when c.mundur_pada is not null or s.mundur_pada is not null then 'mundur'
    when c.status='ditolak' or c.hasil_pembiayaan='tidak_lolos'
      or p.rincian_biaya->>'verifikasi_tarif_kip'='menunggu' then 'tidak_lolos'
    when s.ditetapkan_pada is not null then 'ditetapkan'
    when s.dicalonkan_pada is not null then 'dicalonkan'
    else 'seleksi' end as tahap
  from pmb_private.kip_calon_terdaftar c
  join public.pendaftaran p on p.id=c.id
  left join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=c.id
  where c.tahun=p_tahun
 )
 select jsonb_build_object('total',count(*),'seleksi',count(*) filter(where tahap='seleksi'),
  'dicalonkan',count(*) filter(where tahap='dicalonkan'),'ditetapkan',count(*) filter(where tahap='ditetapkan'),
  'tidak_lolos',count(*) filter(where tahap='tidak_lolos'),'mundur',count(*) filter(where tahap='mundur'))
 into hasil from baris;
 return hasil;
end $$;
revoke all on function public.kip_kartu_rekap(integer) from public,anon;
grant execute on function public.kip_kartu_rekap(integer) to authenticated;

