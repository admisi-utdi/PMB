-- Target mahasiswa baru dihitung lintas gelombang dan versi dalam satu tahun akademik.
-- Target ini hanya untuk pemantauan, terpisah dari kuota dan keputusan KIP.
create table pmb_private.target_pmb (
 tahun integer not null,
 kode_prodi text not null references public.program_studi(kode),
 target integer check (target>=0),
 revisi uuid not null default gen_random_uuid(),
 primary key(tahun,kode_prodi)
);
create index target_pmb_prodi on pmb_private.target_pmb(kode_prodi);
create table pmb_private.riwayat_target_pmb (
 revisi uuid primary key,
 tahun integer not null,
 kode_prodi text not null,
 sebelumnya integer,
 target integer,
 petugas_id uuid not null,
 dicatat_pada timestamptz not null default clock_timestamp()
);
alter table pmb_private.target_pmb enable row level security;
alter table pmb_private.riwayat_target_pmb enable row level security;
revoke all on pmb_private.target_pmb,pmb_private.riwayat_target_pmb from public,anon,authenticated;

create function pmb_private.dashboard_admin_pmb(p_tahun integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare tahun_pilihan integer; hasil jsonb;
begin
 if auth.uid() is null or public.admin_pmb() is not true then
  raise exception 'Dashboard hanya untuk Admin aktif.' using errcode='42501';
 end if;
 select k.tahun_akademik_mulai into tahun_pilihan from public.konfigurasi_pmb k
 where k.tahun_akademik_mulai is not null and (p_tahun is null or k.tahun_akademik_mulai=p_tahun)
 order by (k.status='terbit') desc,k.tahun_akademik_mulai desc limit 1;
 if p_tahun is not null and tahun_pilihan is null then raise exception 'Tahun akademik PMB tidak ditemukan.'; end if;

 -- Satu baris per pendaftaran. Gabungkan tagihan aktif dulu agar angsuran
 -- tidak menggandakan angka. Tahap mengikuti tahapProses dan pembayaran-pmb.
 with calon as (
  select p.id,p.kode_prodi,p.status,p.mundur_pada,p.hasil_pembiayaan,
   case when p.rincian_biaya->>'biaya_daftar' ~ '^[0-9]+([.][0-9]+)?$'
        then (p.rincian_biaya->>'biaya_daftar')::numeric
        when p.rincian_biaya->'biaya_daftar'='null'::jsonb then 0 end biaya_daftar,
   case when p.rincian_biaya->>'tagihan_pertama' ~ '^[0-9]+([.][0-9]+)?$'
        then (p.rincian_biaya->>'tagihan_pertama')::numeric end total_awal,
   coalesce(p.rincian_biaya->'individual','null'::jsonb) not in ('null'::jsonb,'false'::jsonb) individual,
   coalesce(p.rincian_biaya->>'kelompok',b.kelompok,'')='kip' kip,
   coalesce(a.jalur_masuk,b.jalur,'non_rpl') jalur,
   case when ps.jenjang='S2' then 'tanpa_kelas' else coalesce(b.kelas,'reguler') end kelas,
   coalesce(trim(a.provinsi_tinggal),'') provinsi,
   n.pendaftaran_id is not null terbit,n.status_nim,n.diaktivasi_pada
  from public.pendaftaran p
  join public.konfigurasi_pmb k on k.id=p.konfigurasi_id
  join public.program_studi ps on ps.kode=p.kode_prodi
  left join public.paket_biaya_pmb b on b.id=p.paket_biaya_id
  left join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id
  left join public.penerbitan_nim_pmb n on n.pendaftaran_id=p.id
  where k.tahun_akademik_mulai=tahun_pilihan
 ), tagih as (
  select c.id,
   bool_or(t.jenis='pendaftaran' and t.nominal>0) ada_daftar,
   bool_or(t.jenis='pendaftaran' and t.nominal>0 and t.status<>'lunas') tunggakan_daftar,
   bool_or(t.pembayar='calon' and (t.jenis='kuliah_pertama' or (t.jenis='ipi' and t.urutan=1))
           and t.nominal>0 and t.status<>'lunas') tunggakan_awal,
   bool_or(t.pembayar='calon' and (
    (t.jenis='kuliah_pertama' and (t.nominal>0 or (c.individual and t.status='lunas')))
    or (t.jenis='ipi' and t.urutan=1 and c.total_awal>0 and c.total_awal=t.nominal)
   )) ada_awal
  from calon c join public.tagihan t on t.pendaftaran_id=c.id and t.aktif
  where t.jenis in ('pendaftaran','kuliah_pertama','ipi')
  group by c.id
 ), peserta as materialized (
  select c.kode_prodi,c.kip,c.jalur,c.kelas,c.provinsi,
   case
    when c.mundur_pada is not null or c.status='ditolak' or c.status_nim='dilepas' then 'ditolak'
    when c.diaktivasi_pada is not null then 'selesai'
    when c.terbit then 'nim'
    when c.biaya_daftar is null or (c.biaya_daftar>0 and t.ada_daftar is not true) or t.tunggakan_daftar then 'pembayaran'
    when c.status<>'diterima' then 'pemeriksaan'
    when c.hasil_pembiayaan='menunggu' or t.tunggakan_awal then 'pembayaran'
    when c.hasil_pembiayaan='lolos' or t.ada_awal then 'nim'
    else 'pembayaran'
   end tahap
  from calon c left join tagih t on t.id=c.id
 ), per_prodi as (
  select kode_prodi,count(*) pendaftar,count(*) filter(where tahap='selesai') aktif
  from peserta group by kode_prodi
 )
 select jsonb_build_object(
  'tahun',tahun_pilihan,
  'daftar_tahun',array(select distinct k.tahun_akademik_mulai from public.konfigurasi_pmb k
                      where k.tahun_akademik_mulai is not null order by 1 desc),
  'jumlah',count(*),
  'tahap',jsonb_build_object(
   'pemeriksaan',count(*) filter(where tahap='pemeriksaan'),
   'pembayaran',count(*) filter(where tahap='pembayaran'),
   'nim',count(*) filter(where tahap='nim'),
   'selesai',count(*) filter(where tahap='selesai'),
   'ditolak',count(*) filter(where tahap='ditolak')
  ),
  'rekap',jsonb_build_object(
   'rpl',count(*) filter(where jalur='rpl'),
   'non_rpl',count(*) filter(where jalur='non_rpl'),
   'pagi',count(*) filter(where kelas='reguler'),
   'karyawan',count(*) filter(where kelas='karyawan'),
   'tanpa_kelas',count(*) filter(where kelas='tanpa_kelas'),
   'kip',count(*) filter(where kip),
   'non_kip',count(*) filter(where not kip)
  ),
  'sebaran',coalesce((select jsonb_agg(to_jsonb(w) order by w.jumlah desc,w.provinsi) from (
    select provinsi,count(*) jumlah from peserta group by provinsi
  ) w),'[]'::jsonb),
  'prodi',coalesce((select jsonb_agg(jsonb_build_object(
   'kode_prodi',ps.kode,'nama',ps.nama,'jenjang',ps.jenjang,'target',t.target,'revisi',t.revisi,
   'pendaftar',coalesce(p.pendaftar,0),'aktif',coalesce(p.aktif,0)
  ) order by ps.jenjang,ps.nama,ps.kode)
  from public.program_studi ps
  left join per_prodi p on p.kode_prodi=ps.kode
  left join pmb_private.target_pmb t on t.kode_prodi=ps.kode and t.tahun=tahun_pilihan),'[]'::jsonb)
 ) into hasil from peserta;
 return hasil;
end $$;

create function pmb_private.simpan_target_pmb(p_tahun integer,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare baris record; lama pmb_private.target_pmb%rowtype; versi uuid;
begin
 if auth.uid() is null or public.admin_pmb() is not true then
  raise exception 'Pengaturan target hanya untuk Admin aktif.' using errcode='42501';
 end if;
 if not exists(select 1 from public.konfigurasi_pmb where tahun_akademik_mulai=p_tahun) then
  raise exception 'Tahun akademik PMB tidak ditemukan.';
 end if;
 if jsonb_typeof(p_data) is distinct from 'array' or p_data='[]'::jsonb then
  raise exception 'Isi target prodi yang akan disimpan.';
 end if;
 if exists(select 1 from jsonb_array_elements(p_data) e where not (e ? 'target')
           or (e->'target'<>'null'::jsonb and (jsonb_typeof(e->'target')<>'number' or e->>'target' !~ '^[0-9]+$'))) then
  raise exception 'Target harus berupa bilangan bulat mulai dari 0.';
 end if;
 for baris in select * from jsonb_to_recordset(p_data)
  as r(kode_prodi text,target integer,revisi uuid) order by kode_prodi
 loop
  if not exists(select 1 from public.program_studi where kode=baris.kode_prodi) then
   raise exception 'Program studi tidak ditemukan.';
  end if;
  select * into lama from pmb_private.target_pmb t
   where t.tahun=p_tahun and t.kode_prodi=baris.kode_prodi for update;
  if lama.revisi is distinct from baris.revisi then
   raise exception 'Target prodi sudah berubah. Muat ulang sebelum menyimpan.';
  end if;
  if lama.target is not distinct from baris.target then continue; end if;
  versi:=gen_random_uuid();
  if lama.revisi is null then
   insert into pmb_private.target_pmb(tahun,kode_prodi,target,revisi)
    values(p_tahun,baris.kode_prodi,baris.target,versi) on conflict do nothing;
   if not found then raise exception 'Target prodi sudah berubah. Muat ulang sebelum menyimpan.'; end if;
  else
   update pmb_private.target_pmb set target=baris.target,revisi=versi
    where tahun=p_tahun and kode_prodi=baris.kode_prodi;
  end if;
  insert into pmb_private.riwayat_target_pmb(revisi,tahun,kode_prodi,sebelumnya,target,petugas_id)
   values(versi,p_tahun,baris.kode_prodi,lama.target,baris.target,auth.uid());
 end loop;
end $$;

create function public.dashboard_admin_pmb(p_tahun integer default null)
returns jsonb language sql stable security invoker set search_path=''
return pmb_private.dashboard_admin_pmb(p_tahun);
create function public.simpan_target_pmb(p_tahun integer,p_data jsonb)
returns void language sql security invoker set search_path=''
return pmb_private.simpan_target_pmb(p_tahun,p_data);
revoke all on function pmb_private.dashboard_admin_pmb(integer),public.dashboard_admin_pmb(integer),
 pmb_private.simpan_target_pmb(integer,jsonb),public.simpan_target_pmb(integer,jsonb) from public,anon;
grant execute on function pmb_private.dashboard_admin_pmb(integer),public.dashboard_admin_pmb(integer),
 pmb_private.simpan_target_pmb(integer,jsonb),public.simpan_target_pmb(integer,jsonb) to authenticated;
notify pgrst,'reload schema';
