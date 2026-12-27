-- Calon hanya menerima timestamp pembayaran sendiri. Riwayat audit petugas tetap terlindungi.
create function public.waktu_validasi_tagihan_calon_pmb(p_pendaftaran uuid)
returns table(tagihan_id uuid, divalidasi_pada timestamptz)
language sql stable security definer set search_path='' as $$
 select t.id, audit.dicatat_pada
 from public.pendaftaran p
 join public.tagihan t on t.pendaftaran_id=p.id
 join lateral (
  select v.dicatat_pada from public.riwayat_verifikasi_pembayaran_pmb v
  where v.tagihan_id=t.id and v.status_sesudah='lunas'
  order by v.urutan desc limit 1
 ) audit on true
 where p.id=p_pendaftaran and p.pengguna_id=(select auth.uid())
  and public.calon_pmb_aktif() and t.status='lunas'
  and (t.jenis='pendaftaran' or p.status='diterima');
$$;
revoke all on function public.waktu_validasi_tagihan_calon_pmb(uuid) from public,anon;
grant execute on function public.waktu_validasi_tagihan_calon_pmb(uuid) to authenticated;

alter function public.simpan_registrasi_lanjutan(uuid,jsonb)
 rename to simpan_registrasi_sebelum_validasi_telepon_pmb;
revoke all on function public.simpan_registrasi_sebelum_validasi_telepon_pmb(uuid,jsonb)
 from public,anon,authenticated;

create function public.simpan_registrasi_lanjutan(p_pendaftaran uuid,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 orang_tua text;
 nomor text;
begin
 foreach orang_tua in array array['ayah','ibu'] loop
  nomor := nullif(trim(p_data->>('telepon_'||orang_tua)),'');
  if (p_data->>(orang_tua||'_meninggal')) is distinct from 'true'
   and nomor is not null and nomor !~ '^[+][1-9][0-9]{7,14}$' then
   raise exception 'Nomor telepon/WhatsApp % harus memakai format internasional, misalnya +628123456789.',orang_tua;
  end if;
 end loop;
 perform public.simpan_registrasi_sebelum_validasi_telepon_pmb(p_pendaftaran,p_data);
end $$;
revoke all on function public.simpan_registrasi_lanjutan(uuid,jsonb) from public,anon;
grant execute on function public.simpan_registrasi_lanjutan(uuid,jsonb) to authenticated;
