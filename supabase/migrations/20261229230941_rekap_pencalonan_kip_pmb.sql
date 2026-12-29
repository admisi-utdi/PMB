-- Satu baris per pencalonan. Status terakhir dihitung dari data UTDI,
-- sedangkan desil selalu dibaca dari impor terakhir untuk tahun yang sama.
create function pmb_private.rekap_pencalonan_kip_pmb(p_tahun integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;
begin
 if auth.uid() is null or public.admin_pmb() is not true then
  raise exception 'Rekap pencalonan KIP hanya untuk Admin aktif' using errcode='42501';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object(
   'id',c.id, 'nomor',c.nomor, 'nama',c.nama, 'jenis_kip',s.jenis_kip,
   'desil',k.desil, 'prodi_dicalonkan',s.prodi_dicalonkan,
   'dicalonkan_pada',s.dicalonkan_pada, 'ditetapkan_pada',s.ditetapkan_pada,
   'status',case when c.mundur_pada is not null or s.mundur_pada is not null then 'mundur'
                 when c.status='ditolak' or c.hasil_pembiayaan='tidak_lolos'
                   or p.rincian_biaya->>'verifikasi_tarif_kip'='menunggu' then 'tidak_lolos'
                 when s.ditetapkan_pada is not null then 'ditetapkan'
                 else 'dicalonkan' end
 ) order by s.dicalonkan_pada desc,c.nomor,c.id),'[]'::jsonb)
 into hasil
 from pmb_private.kip_seleksi_pmb s
 join pmb_private.kip_calon_terdaftar c on c.id=s.pendaftaran_id
 join public.pendaftaran p on p.id=c.id
 left join pmb_private.kip_portal_pmb k on (k.tahun,k.nik)=(c.tahun,c.nik)
 where c.tahun=p_tahun and s.dicalonkan_pada is not null;
 return hasil;
end $$;

-- Referensi terikat saat definisi, tanpa membuka akses ke skema privat.
create function public.rekap_pencalonan_kip_pmb(p_tahun integer)
returns jsonb language sql stable security invoker set search_path=''
return pmb_private.rekap_pencalonan_kip_pmb(p_tahun);
revoke all on function pmb_private.rekap_pencalonan_kip_pmb(integer),
 public.rekap_pencalonan_kip_pmb(integer) from public,anon;
grant execute on function pmb_private.rekap_pencalonan_kip_pmb(integer),
 public.rekap_pencalonan_kip_pmb(integer) to authenticated;

-- Menerima PMB atau memilih paket lolos terlalu dini akan mengunci seleksi.
-- Penetapan KIP tetap tidak menerbitkan keputusan PMB maupun tagihan.
create function pmb_private.jaga_urutan_penerimaan_kip() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if not exists(select 1 from public.data_kip_pendaftaran d where d.pendaftaran_id=new.id) then
  return new;
 end if;
 if new.hasil_pembiayaan='menunggu' then
  raise exception 'Selesaikan keputusan pembiayaan KIP di Proses paket sebelum menetapkan DITERIMA.';
 end if;
 if new.hasil_pembiayaan='lolos' and not exists(
  select 1 from pmb_private.kip_seleksi_pmb s
  where s.pendaftaran_id=new.id and s.ditetapkan_pada is not null and s.mundur_pada is null
 ) then
  raise exception 'Tetapkan penerima di Kelola KIP setelah pemeriksaan berkas sebelum memilih hasil Lolos.';
 end if;
 return new;
end $$;
revoke all on function pmb_private.jaga_urutan_penerimaan_kip() from public,anon,authenticated;
create trigger jaga_urutan_penerimaan_kip
before update of status,hasil_pembiayaan on public.pendaftaran
for each row when (
 (new.status='diterima' and old.status is distinct from new.status and new.hasil_pembiayaan in ('menunggu','lolos'))
 or (new.hasil_pembiayaan='lolos' and old.hasil_pembiayaan is distinct from new.hasil_pembiayaan)
) execute function pmb_private.jaga_urutan_penerimaan_kip();
notify pgrst,'reload schema';
