-- Sumber surat pernyataan bagi calon KIP yang sudah dicalonkan dan belum mundur.
-- NIM boleh belum ada; setiap nomor hanya ditampilkan apabila masih berlaku.
create function public.daftar_surat_tidak_mundur_kip_pmb(p_tahun integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;
begin
  if auth.uid() is null or public.admin_pmb() is not true then
    raise exception 'Surat Tidak Mundur KIP hanya untuk Admin aktif' using errcode='42501';
  end if;
  if p_tahun not between 2000 and 2099 then
    raise exception 'Tahun akademik tidak valid';
  end if;
  select coalesce(jsonb_agg(to_jsonb(b) order by b.nama,b.nomor),'[]'::jsonb) into hasil
  from (
    select p.id,p.nomor,p.nama,s.jenis_kip,ps.nama as prodi,
      k.nomor_kip,a.tempat_lahir,a.tanggal_lahir,
      case when n.status_nim='berlaku' then n.nim else null end as nim,
      nullif(btrim(d.nama_ibu_kandung),'') as nama_ibu,
      s.dicalonkan_pada,s.ditetapkan_pada
    from public.pendaftaran p
    join public.konfigurasi_pmb konf on konf.id=p.konfigurasi_id and konf.tahun_akademik_mulai=p_tahun
    join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p.id
      and s.dicalonkan_pada is not null and s.mundur_pada is null
      and s.jenis_kip in ('reguler','aspirasi')
    join public.program_studi ps on ps.kode=s.prodi_dicalonkan
    join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id and a.jenis_identitas='nik'
    left join pmb_private.kip_portal_pmb k on (k.tahun,k.nik)=(p_tahun,a.nomor_identitas)
    left join public.data_kip_pendaftaran d on d.pendaftaran_id=p.id
    left join public.penerbitan_nim_pmb n on n.pendaftaran_id=p.id
    where p.mundur_pada is null and p.status<>'ditolak'
  ) b;
  return hasil;
end $$;
revoke all on function public.daftar_surat_tidak_mundur_kip_pmb(integer) from public,anon;
grant execute on function public.daftar_surat_tidak_mundur_kip_pmb(integer) to authenticated;
notify pgrst,'reload schema';
