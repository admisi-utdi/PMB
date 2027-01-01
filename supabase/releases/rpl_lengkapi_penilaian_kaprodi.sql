-- Ambil hanya kampus asal pengajuan yang sudah dapat dilihat Kaprodi.
create function public.rpl_asal_kampus_kaprodi() returns table(id uuid,institusi_asal text)
language sql stable security definer set search_path='' as $$
  select j.id,j.institusi_asal
  from public.rpl_daftar_pengajuan() q
  join pmb_private.rpl_pengajuan j on j.id=q.id
  join public.pengguna u on u.id=auth.uid() and u.aktif and u.peran='kaprodi'
  join pmb_private.rpl_akses_prodi a on a.pengguna_id=u.id and a.kode_prodi=j.kode_prodi and a.aktif;
$$;

-- Lengkapi mata kuliah tanpa keputusan, tetap melalui aturan simpan Kaprodi.
create function public.rpl_tandai_sisa_tidak_diakui(p_asesmen uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare
  kurikulum uuid;
  mk record;
  jumlah integer:=0;
begin
  select a.kurikulum_id into kurikulum
  from pmb_private.rpl_asesmen a
  join pmb_private.rpl_pengajuan j on j.id=a.pengajuan_id and j.status='asesmen'
  join public.pengguna u on u.id=auth.uid() and u.aktif and u.peran='kaprodi'
  join pmb_private.rpl_akses_prodi ap on ap.pengguna_id=u.id and ap.kode_prodi=j.kode_prodi and ap.aktif
  where a.id=p_asesmen and a.status='draf' and a.asesor_id=u.id
    and exists(select 1 from pmb_private.rpl_pengaturan where aktif)
  for update of a;
  if not found then raise exception 'Draf asesmen aktif tidak tersedia untuk akun ini.'; end if;

  for mk in
    select m.id from pmb_private.rpl_mata_kuliah m
    where m.kurikulum_id=kurikulum and m.aktif
      and not exists(select 1 from pmb_private.rpl_asesmen_mk am
        where am.asesmen_id=p_asesmen and am.mata_kuliah_id=m.id)
  loop
    perform public.rpl_simpan_penilaian_mk(p_asesmen,mk.id,null,null,null,null,null);
    jumlah:=jumlah+1;
  end loop;
  return jumlah;
end $$;

revoke all on function public.rpl_asal_kampus_kaprodi() from public,anon;
revoke all on function public.rpl_tandai_sisa_tidak_diakui(uuid) from public,anon;
grant execute on function public.rpl_asal_kampus_kaprodi() to authenticated;
grant execute on function public.rpl_tandai_sisa_tidak_diakui(uuid) to authenticated;
