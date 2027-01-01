-- DRAF: admin menetapkan akun Kaprodi dan penugasan prodi, tercatat pada audit akses PMB.
begin;
create function public.rpl_tetapkan_kaprodi(p_pengguna uuid,p_prodi text,p_alasan text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_lama public.pengguna%rowtype;
begin
  if not public.admin_pmb() then raise exception 'Hanya admin PMB yang dapat menetapkan Kaprodi.'; end if;
  if length(btrim(coalesce(p_alasan,''))) < 5 then raise exception 'Alasan penugasan wajib diisi.'; end if;
  if not exists(select 1 from public.program_studi where kode=p_prodi) then
    raise exception 'Program studi tidak dikenal.';
  end if;
  select * into v_lama from public.pengguna where id=p_pengguna for update;
  if not found or not v_lama.aktif or v_lama.peran='admin' or
      exists(select 1 from public.pendaftaran where pengguna_id=p_pengguna) then
    raise exception 'Akun tidak dapat ditetapkan sebagai Kaprodi.';
  end if;
  update public.pengguna set peran='kaprodi' where id=p_pengguna;
  insert into pmb_private.rpl_akses_prodi(pengguna_id,kode_prodi,aktif)
  values(p_pengguna,p_prodi,true)
  on conflict (pengguna_id,kode_prodi) do update set aktif=true;
  insert into public.riwayat_akses_pengguna
    (pengguna_id,admin_id,peran_lama,peran_baru,aktif_lama,aktif_baru,alasan)
  values(p_pengguna,auth.uid(),v_lama.peran,'kaprodi',v_lama.aktif,true,
    btrim(p_alasan)||' | Prodi: '||p_prodi);
end $$;
revoke all on function public.rpl_tetapkan_kaprodi(uuid,text,text) from public,anon;
grant execute on function public.rpl_tetapkan_kaprodi(uuid,text,text) to authenticated;

create function public.rpl_cabut_akses_kaprodi(p_pengguna uuid,p_prodi text,p_alasan text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.admin_pmb() then raise exception 'Hanya admin PMB yang dapat mencabut akses Kaprodi.'; end if;
  if length(btrim(coalesce(p_alasan,''))) < 5 then raise exception 'Alasan pencabutan wajib diisi.'; end if;
  update pmb_private.rpl_akses_prodi set aktif=false
  where pengguna_id=p_pengguna and kode_prodi=p_prodi and aktif;
  if not found then raise exception 'Penugasan aktif tidak ditemukan.'; end if;
  insert into public.riwayat_akses_pengguna
    (pengguna_id,admin_id,peran_lama,peran_baru,aktif_lama,aktif_baru,alasan)
  values(p_pengguna,auth.uid(),'kaprodi','kaprodi',true,true,
    btrim(p_alasan)||' | Cabut prodi: '||p_prodi);
end $$;
revoke all on function public.rpl_cabut_akses_kaprodi(uuid,text,text) from public,anon;
grant execute on function public.rpl_cabut_akses_kaprodi(uuid,text,text) to authenticated;

create function public.rpl_daftar_akses_kaprodi(p_pengguna uuid)
returns table(kode_prodi text,nama_prodi text,aktif boolean)
language sql stable security definer set search_path = '' as $$
  select a.kode_prodi,ps.nama,a.aktif
  from pmb_private.rpl_akses_prodi a
  join public.program_studi ps on ps.kode=a.kode_prodi
  where a.pengguna_id=p_pengguna and public.admin_pmb();
$$;
revoke all on function public.rpl_daftar_akses_kaprodi(uuid) from public,anon;
grant execute on function public.rpl_daftar_akses_kaprodi(uuid) to authenticated;
commit;
