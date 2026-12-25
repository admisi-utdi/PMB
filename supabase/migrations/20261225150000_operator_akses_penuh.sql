-- Keputusan pemilik: operator aktif memiliki hak kerja PMB setara admin.
-- Nama fungsi dipertahankan agar kebijakan RLS dan RPC lama tetap konsisten.
create or replace function public.admin_pmb()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.pengguna
    where id = (select auth.uid())
      and peran in ('admin', 'operator')
      and aktif
  )
$$;
