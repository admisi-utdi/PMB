-- Salin seluruh aturan berkas ke versi baru, termasuk aturan paket spesifik.
create or replace function public.salin_persyaratan_pmb() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_sumber uuid;
begin
  if new.status <> 'rancangan' then return new; end if;
  select id into v_sumber from public.konfigurasi_pmb
  where id<>new.id and status='terbit' order by terbit_pada desc nulls last limit 1;
  if v_sumber is null then return new; end if;

  insert into public.persyaratan_pmb
    (konfigurasi_id,jenis,nama,keterangan,jenjang,jalur,kelompok,dasar_seleksi,
     kode_prodi,paket_id,format_berkas,wajib,aktif,urutan)
  select new.id,r.jenis,r.nama,r.keterangan,r.jenjang,r.jalur,r.kelompok,
    r.dasar_seleksi,r.kode_prodi,pbaru.id,r.format_berkas,r.wajib,r.aktif,r.urutan
  from public.persyaratan_pmb r
  left join public.paket_biaya_pmb plama on plama.id=r.paket_id
  left join lateral (
    select p.id from public.paket_biaya_pmb p
    left join public.gelombang_pmb gl on gl.id=plama.gelombang_id
    left join public.gelombang_pmb gb on gb.id=p.gelombang_id
    where p.konfigurasi_id=new.id and p.kode_prodi=plama.kode_prodi
      and p.nama=plama.nama and p.kelompok=plama.kelompok
      and p.program is not distinct from plama.program
      and p.hasil=plama.hasil
      and gb.nama is not distinct from gl.nama
    order by p.id limit 1
  ) pbaru on true
  where r.konfigurasi_id=v_sumber
    and (r.paket_id is null or pbaru.id is not null);
  return new;
end $$;
