-- Rekap khusus Admin; hak baca mengikuti antrean RPL yang sudah disahkan PMB.
create or replace function public.rpl_rekap_admin()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;
begin
 if not public.admin_pmb() then raise exception 'Hanya Admin PMB.'; end if;
 select coalesce(jsonb_agg(to_jsonb(r) order by r.dibuat_pada desc),'[]'::jsonb) into hasil
 from (
  select d.*,ps.nama as nama_prodi,j.institusi_asal,
   (case when j.kasus_a1 is not null then 1 else 0 end+
    case when j.status_perkawinan is not null then 1 else 0 end+
    case when nullif(btrim(j.kebangsaan),'') is not null then 1 else 0 end+
    case when nullif(btrim(j.pendidikan_terakhir),'') is not null then 1 else 0 end+
    case when nullif(btrim(j.institusi_asal),'') is not null then 1 else 0 end) as biodata_terisi,
   dok.unggah,dok.sesuai,dok.perbaiki,dok.menunggu,dok.wajib_total,dok.wajib_unggah,dok.wajib_sesuai
  from public.rpl_daftar_pengajuan() d
  join pmb_private.rpl_pengajuan j on j.id=d.id
  join public.program_studi ps on ps.kode=j.kode_prodi
  cross join lateral (
   with terbaru as (
    select distinct on (b.jenis) b.jenis,b.status from pmb_private.rpl_berkas b
    where b.pengajuan_id=j.id and b.kategori='awal' order by b.jenis,b.versi desc
   ), syarat as (
    select a.kode,(a.wajib or a.kode=case j.kasus_a1 when 'lulusan' then 'a1_ijazah'
       when 'pindahan' then 'a1_pindah' when 'mengundurkan_diri' then 'a1_pengunduran_diri' end
      or a.kode='a2' and j.dasar_rekognisi in ('transfer','keduanya')) is true as wajib
    from pmb_private.rpl_jenis_dokumen_asesmen a where a.aktif and
     (a.kode=case j.kasus_a1 when 'lulusan' then 'a1_ijazah' when 'pindahan' then 'a1_pindah'
       when 'mengundurkan_diri' then 'a1_pengunduran_diri' end or a.kode ~ '^a([2-9]|1[0-6])$')
   )
   select count(t.jenis)::integer as unggah,
    count(*) filter(where t.status='sesuai')::integer as sesuai,
    count(*) filter(where t.status='perbaiki')::integer as perbaiki,
    count(*) filter(where t.status='menunggu')::integer as menunggu,
    count(*) filter(where s.wajib)::integer as wajib_total,
    count(*) filter(where s.wajib and t.jenis is not null)::integer as wajib_unggah,
    count(*) filter(where s.wajib and t.status='sesuai')::integer as wajib_sesuai
   from syarat s left join terbaru t on t.jenis=s.kode
  ) dok
 ) r;
 return hasil;
end $$;
revoke all on function public.rpl_rekap_admin() from public,anon;
grant execute on function public.rpl_rekap_admin() to authenticated;

