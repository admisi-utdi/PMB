alter table public.penerbitan_nim_pmb
 add column email_aktivasi_status text not null default 'belum_dikirim'
  check (email_aktivasi_status in ('belum_dikirim','mengirim','terkirim','gagal')),
 add column email_aktivasi_terkirim_pada timestamptz;

alter function public.aktivasi_nim_pmb(uuid) rename to aktivasi_nim_sebelum_cek_registrasi_pmb;
revoke all on function public.aktivasi_nim_sebelum_cek_registrasi_pmb(uuid) from public,anon,authenticated;
create function public.aktivasi_nim_pmb(p_pendaftaran uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.pendaftaran where id=p_pendaftaran and pengguna_id=auth.uid()
  and status='diterima' and mundur_pada is null for update;
 if not found or not public.calon_pmb_aktif() then
  raise exception 'Pendaftaran belum dapat diaktivasi';
 end if;
 if not exists(select 1 from public.penerbitan_nim_pmb
   where pendaftaran_id=p_pendaftaran and status_nim='berlaku' and diaktivasi_pada is not null)
  and not exists(select 1 from public.registrasi_lanjutan
   where pendaftaran_id=p_pendaftaran and jumlah_saudara_kandung is not null) then
  raise exception 'Isi jumlah saudara kandung dan simpan data registrasi sebelum aktivasi';
 end if;
 perform public.aktivasi_nim_sebelum_cek_registrasi_pmb(p_pendaftaran);
end $$;
revoke all on function public.aktivasi_nim_pmb(uuid) from public,anon;
grant execute on function public.aktivasi_nim_pmb(uuid) to authenticated;
