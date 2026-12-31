-- Data Bulk Rekening memakai kelayakan Lampiran SK; identitas diambil dari
-- formulir PMB, bukan dari peserta impor yang belum diterima.
create table public.bulk_rekening_kip_kampus_pmb (
  id boolean primary key default true check (id),
  nspts text not null default '' check (length(nspts) <= 30),
  diubah_pada timestamptz not null default now(),
  diubah_oleh uuid references public.pengguna(id)
);
insert into public.bulk_rekening_kip_kampus_pmb(id) values(true);
alter table public.bulk_rekening_kip_kampus_pmb enable row level security;
revoke all on public.bulk_rekening_kip_kampus_pmb from public,anon,authenticated;

create function public.simpan_nspts_bulk_rekening_kip_pmb(p_nspts text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or public.admin_pmb() is not true then
    raise exception 'Pengaturan Bulk Rekening hanya untuk Admin aktif' using errcode='42501';
  end if;
  if length(btrim(coalesce(p_nspts,''))) > 30 then
    raise exception 'NSPTS maksimal 30 karakter';
  end if;
  update public.bulk_rekening_kip_kampus_pmb set nspts=btrim(coalesce(p_nspts,'')),
    diubah_pada=now(),diubah_oleh=auth.uid() where id=true;
end $$;
revoke all on function public.simpan_nspts_bulk_rekening_kip_pmb(text) from public,anon;
grant execute on function public.simpan_nspts_bulk_rekening_kip_pmb(text) to authenticated;

create function public.bulk_rekening_kip_pmb(p_tahun integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb; v_nspts text;
begin
  if auth.uid() is null or public.admin_pmb() is not true then
    raise exception 'Bulk Rekening KIP hanya untuk Admin aktif' using errcode='42501';
  end if;
  if p_tahun not between 2000 and 2099 then
    raise exception 'Tahun akademik tidak valid';
  end if;
  select nspts into v_nspts from public.bulk_rekening_kip_kampus_pmb where id=true;
  select coalesce(jsonb_agg(to_jsonb(b) order by b.nama,b.nim,b.nomor),'[]'::jsonb) into hasil
  from (
    select p.id,p.nomor,p.nama,n.nim,ps.kode as kode_prodi,ps.nama as prodi,
      s.jenis_kip,a.nomor_identitas as nik,a.tempat_lahir,a.tanggal_lahir,
      coalesce(nullif(btrim(d.nama_ibu_kandung),''),nullif(btrim(r.nama_ibu),'')) as nama_ibu,
      d.jenis_kelamin,a.alamat_tinggal,a.provinsi_tinggal,a.kabupaten_tinggal,
      a.kecamatan_tinggal,a.desa_kelurahan_tinggal,p.telepon as whatsapp,
      a.email,d.dusun,d.rt,d.rw,
      'Universitas Teknologi Digital Indonesia'::text as nama_ptki,
      v_nspts as nspts,
      'Jl. Raya Janti No. 143, Banguntapan, Bantul, DI Yogyakarta 55198'::text as alamat_pts,
      '55198'::text as kode_pos
    from public.pendaftaran p
    join public.konfigurasi_pmb k on k.id=p.konfigurasi_id and k.tahun_akademik_mulai=p_tahun
    join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p.id
      and s.jenis_kip in ('reguler','aspirasi') and s.ditetapkan_pada is not null and s.mundur_pada is null
    join public.penerbitan_nim_pmb n on n.pendaftaran_id=p.id
      and n.status_nim='berlaku' and n.diterbitkan_pada is not null and nullif(btrim(n.nim),'') is not null
    join public.program_studi ps on ps.kode=p.kode_prodi
    left join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id
    left join public.data_kip_pendaftaran d on d.pendaftaran_id=p.id
    left join public.registrasi_lanjutan r on r.pendaftaran_id=p.id
    where p.status='diterima' and p.hasil_pembiayaan='lolos' and p.mundur_pada is null
  ) b;
  return jsonb_build_object('nspts',coalesce(v_nspts,''),'peserta',hasil);
end $$;
revoke all on function public.bulk_rekening_kip_pmb(integer) from public,anon;
grant execute on function public.bulk_rekening_kip_pmb(integer) to authenticated;
notify pgrst,'reload schema';

