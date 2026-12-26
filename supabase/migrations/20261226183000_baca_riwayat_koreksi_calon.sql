-- Calon hanya dapat membaca riwayat koreksi pada pendaftarannya sendiri.
create policy baca_koreksi_pilihan_sendiri on public.koreksi_pilihan_pmb
 for select to authenticated using (
  exists (
   select 1 from public.pendaftaran p
   where p.id = pendaftaran_id and p.pengguna_id = auth.uid()
  )
 );
