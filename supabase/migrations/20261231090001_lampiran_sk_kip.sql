-- Lampiran SK KIP hanya berisi peserta yang sudah ditetapkan, diterima di PMB,
-- dan memiliki NIM terbit yang masih berlaku. Aktivasi NIM tidak disyaratkan.
create function public.lampiran_sk_kip_pmb(p_tahun integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;
begin
  if auth.uid() is null or public.admin_pmb() is not true then
    raise exception 'Lampiran SK KIP hanya untuk Admin aktif' using errcode='42501';
  end if;
  if p_tahun not between 2000 and 2099 then
    raise exception 'Tahun akademik tidak valid';
  end if;
  select coalesce(jsonb_agg(to_jsonb(b) order by b.nama,b.nim,b.nomor),'[]'::jsonb) into hasil
  from (
    select p.id,p.nomor,p.nama,n.nim,ps.kode as kode_prodi,ps.nama as prodi,
      ps.jenjang,s.jenis_kip,ak.kategori as akreditasi
    from public.pendaftaran p
    join public.konfigurasi_pmb k on k.id=p.konfigurasi_id and k.tahun_akademik_mulai=p_tahun
    join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p.id
      and s.jenis_kip in ('reguler','aspirasi') and s.ditetapkan_pada is not null and s.mundur_pada is null
    join public.penerbitan_nim_pmb n on n.pendaftaran_id=p.id
      and n.status_nim='berlaku' and n.diterbitkan_pada is not null and nullif(btrim(n.nim),'') is not null
    join public.program_studi ps on ps.kode=p.kode_prodi
    left join public.akreditasi_prodi_kip_pmb ak on (ak.tahun,ak.kode_prodi)=(p_tahun,ps.kode)
    where p.status='diterima' and p.hasil_pembiayaan='lolos' and p.mundur_pada is null
  ) b;
  return hasil;
end $$;
revoke all on function public.lampiran_sk_kip_pmb(integer) from public,anon;
grant execute on function public.lampiran_sk_kip_pmb(integer) to authenticated;
notify pgrst,'reload schema';

