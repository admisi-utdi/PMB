-- Tagihan kuliah boleh disiapkan lebih awal untuk simulasi, tetapi
-- pembayaran registrasi baru dapat disahkan setelah keputusan diterima.
create function public.jaga_pembayaran_registrasi_setelah_diterima_pmb()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_status text;
begin
 if new.jenis='kuliah_pertama' and new.status='lunas'
  and new.status is distinct from old.status then
  select p.status into v_status from public.pendaftaran p
   where p.id=new.pendaftaran_id;
  if v_status is distinct from 'diterima' then
   raise exception 'Pembayaran registrasi baru dapat diverifikasi setelah calon diterima';
  end if;
 end if;
 return new;
end $$;
create trigger jaga_pembayaran_registrasi_setelah_diterima_pmb
 before update of status on public.tagihan for each row
 execute function public.jaga_pembayaran_registrasi_setelah_diterima_pmb();
revoke all on function public.jaga_pembayaran_registrasi_setelah_diterima_pmb()
 from public,anon,authenticated;
