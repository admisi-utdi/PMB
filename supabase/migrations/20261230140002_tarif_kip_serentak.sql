-- Satu transaksi untuk paket KIP yang sudah disiapkan di Matriks.
-- Pertahankan identitas, cakupan gelombang, dan status buka setiap paket.
create function public.simpan_tarif_kip_s1(
 p_konfigurasi uuid, p_prodi text, p_tarif jsonb, p_sebelum jsonb
) returns integer
language plpgsql security definer set search_path='' as $$
declare
 target text[];
 paket_ids uuid[];
 aktual jsonb;
 sebelumnya jsonb;
 masalah record;
 daftar bigint;
 spp bigint;
 i bigint;
 dana bigint;
 bulan integer;
begin
 if auth.uid() is null or public.admin_pmb() is not true then
  raise exception 'Hanya Admin yang bisa mengatur tarif KIP.' using errcode='42501';
 end if;
 -- Sama dengan kunci simpan_paket_biaya_pmb dan penerbitan versi.
 perform 1 from public.konfigurasi_pmb where id=p_konfigurasi and status='rancangan' for update;
 if not found then raise exception 'Tarif hanya dapat diubah pada rancangan.'; end if;
 if jsonb_typeof(p_tarif) is distinct from 'object' or exists(
  select 1 from unnest(array['biaya_daftar','biaya_berkala','ipi','kemahasiswaan','bulan_awal']) f
  where jsonb_typeof(p_tarif->f) is distinct from 'number' or p_tarif->>f !~ '^[0-9]{1,16}$'
 ) then raise exception 'Isi nominal dan jumlah bulan dengan bilangan bulat tanpa tanda.'; end if;
 daftar:=(p_tarif->>'biaya_daftar')::bigint;
 spp:=(p_tarif->>'biaya_berkala')::bigint;
 i:=(p_tarif->>'ipi')::bigint;
 dana:=(p_tarif->>'kemahasiswaan')::bigint;
 bulan:=(p_tarif->>'bulan_awal')::integer;
 if spp<=0 or bulan not between 1 and 12 or (i>0 and dana>0)
    or daftar+spp*bulan+i+dana>9007199254740991 then
  raise exception 'Periksa SPP subsidi, 1–12 bulan awal, dan pilihan IPI atau dana kemahasiswaan.';
 end if;
 select array_agg(ps.kode order by ps.kode) into target from public.program_studi ps
 where ps.jenjang='S1' and (p_prodi is null or ps.kode=p_prodi);
 if target is null then raise exception 'Pilih program studi S1.'; end if;
 perform 1 from public.gelombang_pmb where konfigurasi_id=p_konfigurasi for share;
 if not found then raise exception 'Belum ada gelombang pada rancangan ini.'; end if;

 select array_agg(s.id),jsonb_agg(to_jsonb(s)-'dibuat_pada' order by s.id) into paket_ids,aktual
 from (
  select b.* from public.paket_biaya_pmb b
  where b.konfigurasi_id=p_konfigurasi and b.kode_prodi=any(target)
    and b.aktif and b.jalur='non_rpl' and b.kelas='reguler' and b.kelompok='kip'
    and b.program='KIP' and b.hasil in ('menunggu','lolos','tidak_lolos')
  order by b.id for update
 ) s;
 select jsonb_agg(p-'dibuat_pada' order by p->>'id') into sebelumnya from jsonb_array_elements(p_sebelum) p;
 if aktual is null or sebelumnya is distinct from aktual then
  raise exception 'Paket KIP belum lengkap atau sudah berubah. Muat ulang sebelum menyimpan.';
 end if;

 -- Satu paket global berlaku di setiap gelombang. Tolak celah dan tumpang tindih.
 select ps.kode,g.nama into masalah
 from unnest(target) ps(kode) cross join public.gelombang_pmb g
 left join public.paket_biaya_pmb b on b.id=any(paket_ids) and b.kode_prodi=ps.kode
  and (b.gelombang_id is null or b.gelombang_id=g.id)
 where g.konfigurasi_id=p_konfigurasi
 group by ps.kode,g.id,g.nama
 having count(b.id)<>3 or count(distinct b.hasil)<>3 or count(distinct b.cara_kuliah)<>1
 limit 1;
 if found then
  raise exception 'Periksa tiga paket KIP % di %. Pastikan lengkap, satu cara kuliah, dan tidak rangkap.',masalah.kode,masalah.nama;
 end if;

 update public.paket_biaya_pmb b set
  biaya_daftar=case when b.hasil='menunggu' then daftar else 0 end,
  biaya_berkala=case when b.hasil='tidak_lolos' then spp else 0 end,
  bulan_awal=case when b.hasil='tidak_lolos' then bulan else b.bulan_awal end,
  ipi=case when b.hasil='tidak_lolos' then i else 0 end,
  kemahasiswaan=case when b.hasil='tidak_lolos' then dana else 0 end,
  pembayar=case when b.hasil='lolos' then 'program' else 'calon' end,
  satuan_berkala='bulan', anvullen_per_sks=0, ipi_saat_daftar=false,
  tunggu_hasil=(b.hasil='menunggu')
 where b.id=any(paket_ids);
 return cardinality(target);
end $$;
revoke all on function public.simpan_tarif_kip_s1(uuid,text,jsonb,jsonb) from public,anon;
grant execute on function public.simpan_tarif_kip_s1(uuid,text,jsonb,jsonb) to authenticated;
notify pgrst,'reload schema';
