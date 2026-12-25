-- Koreksi keputusan pemilik: operator hanya mengelola administrasi calon.
-- Hak mengubah pengaturan PMB, konten, dan pengguna kembali khusus admin.
create or replace function public.admin_pmb()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pengguna
    where id = (select auth.uid())
      and peran = 'admin'
      and aktif
  )
$$;
