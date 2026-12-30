-- Berlaku untuk seluruh PMB lintas tahun dan gelombang. Mulai dalam mode uji.
create table public.pengaturan_whatsapp_pmb (
 id smallint primary key check (id=1),
 aktif boolean not null default false,
 revisi uuid not null default gen_random_uuid(),
 diubah_pada timestamptz not null default now(),
 diubah_oleh uuid references public.pengguna(id) on delete set null
);
insert into public.pengaturan_whatsapp_pmb(id) values(1);

alter table public.pengaturan_whatsapp_pmb enable row level security;
revoke all on public.pengaturan_whatsapp_pmb from public,anon,authenticated,service_role;
grant select(id,aktif,revisi,diubah_pada) on public.pengaturan_whatsapp_pmb to authenticated,service_role;
grant update(aktif) on public.pengaturan_whatsapp_pmb to authenticated;
create policy baca_sakelar_wa_petugas on public.pengaturan_whatsapp_pmb for select to authenticated
 using ((select public.petugas_pmb()));
create policy ubah_sakelar_wa_admin on public.pengaturan_whatsapp_pmb for update to authenticated
 using ((select public.admin_pmb())) with check ((select public.admin_pmb()));

-- Revisi mencegah penimpaan dari tab lama dan mengikat pengiriman ke periode ON yang sama.
create function pmb_private.catat_perubahan_whatsapp_pmb()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 new.revisi:=gen_random_uuid();
 new.diubah_pada:=clock_timestamp();
 new.diubah_oleh:=auth.uid();
 return new;
end $$;
revoke all on function pmb_private.catat_perubahan_whatsapp_pmb() from public,anon,authenticated;
create trigger catat_perubahan_whatsapp before update of aktif on public.pengaturan_whatsapp_pmb
 for each row when (old.aktif is distinct from new.aktif)
 execute function pmb_private.catat_perubahan_whatsapp_pmb();
