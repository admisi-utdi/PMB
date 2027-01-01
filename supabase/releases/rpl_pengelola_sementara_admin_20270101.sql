-- Admin menjalankan tahap Pengelola RPL sementara melalui Kelola RPL.
-- Akun Pengelola tetap didukung; status dan penugasan Kaprodi tetap diperiksa.
create or replace function public.rpl_teruskan_kaprodi(p_pengajuan uuid)
returns void language plpgsql security definer set search_path='' as $$
declare j pmb_private.rpl_pengajuan%rowtype;
begin
 if not exists(select 1 from public.pengguna where id=auth.uid()
  and peran in ('admin','pengelola_rpl') and aktif)
  then raise exception 'Hanya Admin atau Pengelola RPL yang dapat meneruskan ke Kaprodi.'; end if;
 select * into j from pmb_private.rpl_pengajuan where id=p_pengajuan and status='menunggu_pengelola' for update;
 if not found then raise exception 'Pengajuan belum diserahkan Admin.'; end if;
 if not exists(select 1 from pmb_private.rpl_akses_prodi a join public.pengguna u on u.id=a.pengguna_id
  where a.kode_prodi=j.kode_prodi and a.aktif and u.peran='kaprodi' and u.aktif)
  then raise exception 'Belum ada Kaprodi aktif untuk prodi ini.'; end if;
 update pmb_private.rpl_pengajuan set status='asesmen' where id=j.id;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(j.id,auth.uid(),'teruskan_kaprodi',jsonb_build_object('dari',j.status,'ke','asesmen'));
end $$;
revoke all on function public.rpl_teruskan_kaprodi(uuid) from public,anon;
grant execute on function public.rpl_teruskan_kaprodi(uuid) to authenticated;
