-- Calon dapat melihat biaya daftar setelah mengirim formulir.
-- Tagihan kuliah tetap hanya terlihat sesudah keputusan diterima.
drop policy if exists baca_tagihan on public.tagihan;
create policy baca_tagihan on public.tagihan for select to authenticated using (
 public.petugas_pmb() or exists (
  select 1 from public.pendaftaran p
  where p.id=pendaftaran_id
   and p.pengguna_id=(select auth.uid())
   and public.calon_pmb_aktif()
   and p.mundur_pada is null
   and (
    (jenis='pendaftaran' and p.status in ('dikirim','diperiksa','diterima'))
    or (jenis<>'pendaftaran' and p.status='diterima')
   )
 )
);

-- Pengaman tingkat database: keputusan penerimaan dan pemeriksaan baru
-- hanya dapat dibuat sesudah biaya daftar dikonfirmasi Keuangan.
create function public.jaga_biaya_daftar_sebelum_pemeriksaan_pmb()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_biaya numeric;
begin
 if new.status in ('diperiksa','diterima') and new.status is distinct from old.status then
  v_biaya:=coalesce((new.rincian_biaya->>'biaya_daftar')::numeric,0);
  if v_biaya>0 and not exists (
   select 1 from public.tagihan t
   where t.pendaftaran_id=new.id and t.jenis='pendaftaran'
    and t.nominal>0 and t.status='lunas'
  ) then
   raise exception 'Biaya pendaftaran harus diverifikasi Keuangan sebelum pemeriksaan atau penerimaan';
  end if;
  if exists (
   select 1 from public.tagihan t
   where t.pendaftaran_id=new.id and t.jenis='pendaftaran'
    and t.nominal>0 and t.status<>'lunas'
  ) then
   raise exception 'Masih ada biaya pendaftaran yang belum lunas';
  end if;
 end if;
 return new;
end $$;
create trigger jaga_biaya_daftar_sebelum_pemeriksaan_pmb
 before update of status on public.pendaftaran for each row
 execute function public.jaga_biaya_daftar_sebelum_pemeriksaan_pmb();
revoke all on function public.jaga_biaya_daftar_sebelum_pemeriksaan_pmb() from public,anon,authenticated;
