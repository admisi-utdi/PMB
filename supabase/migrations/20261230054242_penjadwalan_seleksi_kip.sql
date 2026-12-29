-- Jadwal aktif ada pada penilaian yang sama dengan tab Seleksi.
alter table pmb_private.kip_seleksi_pmb add column jadwal_tpa timestamptz;
create table pmb_private.kip_riwayat_jadwal(
 id bigint generated always as identity primary key,
 pendaftaran_id uuid not null references public.pendaftaran(id) on delete cascade,
 kegiatan text not null check(kegiatan in ('tpa','wawancara')),
 jadwal_baru timestamptz not null,
 jadwal_lama timestamptz,
 nilai_lama numeric(8,2),
 hasil_lama text,
 catatan_lama text,
 petugas_id uuid not null,
 revisi_baru uuid not null,
 dicatat_pada timestamptz not null default now()
);
create index kip_riwayat_jadwal_peserta on pmb_private.kip_riwayat_jadwal(pendaftaran_id,kegiatan,id desc);
alter table pmb_private.kip_riwayat_jadwal enable row level security;
revoke all on pmb_private.kip_riwayat_jadwal from public,anon,authenticated;

create view pmb_private.kip_peserta_jadwal with (security_invoker=true) as
 select c.tahun,c.id,c.nomor,c.nama,c.kode_prodi,s.revisi,s.jadwal_tpa,s.nilai_tpa,
  s.jadwal_wawancara,coalesce(s.hasil_wawancara,'belum') hasil_wawancara,s.catatan
 from pmb_private.kip_calon_terdaftar c
 join public.pendaftaran p on p.id=c.id
 left join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=c.id
 where c.status in ('dikirim','diperiksa') and c.mundur_pada is null and c.hasil_pembiayaan='menunggu'
  and not (p.rincian_biaya ? 'verifikasi_tarif_kip')
  and s.dicalonkan_pada is null and s.ditetapkan_pada is null and s.mundur_pada is null;
revoke all on pmb_private.kip_peserta_jadwal from public,anon,authenticated;

create function pmb_private.daftar_jadwal_kip_pmb(p_tahun integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or public.admin_pmb() is not true then raise exception 'Hanya Admin aktif yang dapat melihat penjadwalan KIP'; end if;
 return (select coalesce(jsonb_agg((to_jsonb(c)-'catatan')||jsonb_build_object('riwayat',
  (select coalesce(jsonb_agg(jsonb_build_object('kegiatan',r.kegiatan,'jadwal_baru',r.jadwal_baru,
    'jadwal_lama',r.jadwal_lama,'nilai_lama',r.nilai_lama,'hasil_lama',r.hasil_lama,
    'catatan_lama',r.catatan_lama,'dicatat_pada',r.dicatat_pada) order by r.id desc),'[]'::jsonb)
   from pmb_private.kip_riwayat_jadwal r where r.pendaftaran_id=c.id))
   order by c.nomor,c.id),'[]'::jsonb) from pmb_private.kip_peserta_jadwal c where c.tahun=p_tahun);
end $$;

-- Satu transaksi untuk seluruh pilihan. Urutan penguncian konsisten antar-Admin.
create function pmb_private.jadwalkan_kip_pmb(p_tahun integer,p_kegiatan text,p_jadwal timestamptz,p_peserta jsonb)
returns integer language plpgsql security definer set search_path='' as $$
declare
 petugas uuid:=auth.uid(); peserta record; c record; tpa boolean:=p_kegiatan='tpa';
 jumlah integer:=0; versi uuid;
begin
 if petugas is null or public.admin_pmb() is not true then raise exception 'Hanya Admin aktif yang dapat menjadwalkan seleksi KIP'; end if;
 if p_kegiatan is null or p_kegiatan not in ('tpa','wawancara') then raise exception 'Pilih TPA atau wawancara'; end if;
 if p_jadwal is null or not isfinite(p_jadwal) or p_jadwal<=now() or p_jadwal<>date_trunc('minute',p_jadwal)
  then raise exception 'Pilih tanggal dan jam yang akan datang dalam WIB'; end if;
 if jsonb_typeof(p_peserta) is distinct from 'array' or jsonb_array_length(p_peserta)=0
  then raise exception 'Centang peserta terlebih dahulu'; end if;
 if (select count(distinct x.id) from jsonb_to_recordset(p_peserta) as x(id uuid))<>jsonb_array_length(p_peserta)
  then raise exception 'Periksa peserta yang kosong atau ganda'; end if;

 for peserta in select * from jsonb_to_recordset(p_peserta) as x(id uuid,revisi uuid) order by x.id loop
  perform 1 from public.pendaftaran where id=peserta.id for update;
  select * into c from pmb_private.kip_peserta_jadwal where id=peserta.id and tahun=p_tahun;
  if not found or c.revisi is distinct from peserta.revisi then
   raise exception 'Data atau status peserta berubah. Muat ulang dan periksa pilihan kembali';
  end if;
  if p_jadwal in (c.jadwal_tpa,c.jadwal_wawancara) then
   raise exception 'Jadwal sama atau bertabrakan untuk nomor PMB %. Pilih waktu lain',c.nomor;
  end if;
  versi:=gen_random_uuid();
  insert into pmb_private.kip_riwayat_jadwal(pendaftaran_id,kegiatan,jadwal_baru,jadwal_lama,
    nilai_lama,hasil_lama,catatan_lama,petugas_id,revisi_baru)
   values(c.id,p_kegiatan,p_jadwal,case when tpa then c.jadwal_tpa else c.jadwal_wawancara end,
    case when tpa then c.nilai_tpa end,case when not tpa then c.hasil_wawancara end,
    case when not tpa then c.catatan end,petugas,versi);
  insert into pmb_private.kip_seleksi_pmb as s(pendaftaran_id,jadwal_tpa,jadwal_wawancara,petugas_id,revisi)
   values(c.id,case when tpa then p_jadwal end,case when not tpa then p_jadwal end,petugas,versi)
   on conflict(pendaftaran_id) do update set
    jadwal_tpa=case when tpa then p_jadwal else s.jadwal_tpa end,
    nilai_tpa=case when tpa then null else s.nilai_tpa end,
    jadwal_wawancara=case when tpa then s.jadwal_wawancara else p_jadwal end,
    hasil_wawancara=case when tpa then s.hasil_wawancara else 'belum' end,
    catatan=case when tpa then s.catatan else '' end,
    revisi=versi,petugas_id=petugas
   where s.revisi=peserta.revisi;
  if not found then raise exception 'Data seleksi berubah. Muat ulang penjadwalan'; end if;
  jumlah:=jumlah+1;
 end loop;
 return jumlah;
end $$;

-- Form penilaian versi lama tidak boleh menimpa jadwal massal atau
-- mengganti tanggal wawancara sambil membawa hasil lama.
create function pmb_private.jaga_jadwal_kip() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.jadwal_wawancara is distinct from old.jadwal_wawancara then
  if new.jadwal_wawancara is null then
   new.jadwal_wawancara:=old.jadwal_wawancara;
  elsif not exists(select 1 from pmb_private.kip_riwayat_jadwal r
    where r.pendaftaran_id=old.pendaftaran_id and r.kegiatan='wawancara'
    and r.jadwal_baru=new.jadwal_wawancara and r.revisi_baru=new.revisi) then
   raise exception 'Gunakan tab Penjadwalan untuk mengubah jadwal wawancara';
  end if;
 end if;
 return new;
end $$;
revoke all on function pmb_private.jaga_jadwal_kip() from public,anon,authenticated;
create trigger jaga_jadwal_kip before update of jadwal_wawancara on pmb_private.kip_seleksi_pmb
for each row execute function pmb_private.jaga_jadwal_kip();

create function public.daftar_jadwal_kip_pmb(p_tahun integer)
returns jsonb language sql stable security invoker set search_path=''
return pmb_private.daftar_jadwal_kip_pmb(p_tahun);
create function public.jadwalkan_kip_pmb(p_tahun integer,p_kegiatan text,p_jadwal timestamptz,p_peserta jsonb)
returns integer language sql security invoker set search_path=''
return pmb_private.jadwalkan_kip_pmb(p_tahun,p_kegiatan,p_jadwal,p_peserta);
revoke all on function public.daftar_jadwal_kip_pmb(integer),pmb_private.daftar_jadwal_kip_pmb(integer),
 public.jadwalkan_kip_pmb(integer,text,timestamptz,jsonb),pmb_private.jadwalkan_kip_pmb(integer,text,timestamptz,jsonb)
 from public,anon;
grant execute on function public.daftar_jadwal_kip_pmb(integer),pmb_private.daftar_jadwal_kip_pmb(integer),
 public.jadwalkan_kip_pmb(integer,text,timestamptz,jsonb),pmb_private.jadwalkan_kip_pmb(integer,text,timestamptz,jsonb)
 to authenticated;

-- Calon hanya melihat jadwal dan hasil aktif miliknya.
create or replace function public.status_seleksi_kip_calon_pmb()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',c.id,'portal_cocok',k.nik is not null and
  (select count(*) from pmb_private.kip_calon_terdaftar d where d.tahun=c.tahun and d.nik=c.nik and d.mundur_pada is null)=1,
  'nilai_tpa',s.nilai_tpa,'jadwal_tpa',s.jadwal_tpa,
  'tpa_ulang',exists(select 1 from pmb_private.kip_riwayat_jadwal r where r.pendaftaran_id=c.id
    and r.kegiatan='tpa' and (r.jadwal_lama is not null or r.nilai_lama is not null)),
  'wawancara_ulang',exists(select 1 from pmb_private.kip_riwayat_jadwal r where r.pendaftaran_id=c.id
    and r.kegiatan='wawancara' and (r.jadwal_lama is not null or r.hasil_lama<>'belum')),
  'jadwal_wawancara',s.jadwal_wawancara,'hasil_wawancara',s.hasil_wawancara,
  'prodi_dicalonkan',coalesce(ps.nama,s.prodi_dicalonkan),
  'ditetapkan',s.ditetapkan_pada is not null,
  'dicalonkan',s.dicalonkan_pada is not null,
  'mundur',s.mundur_pada is not null,
  'bisa_unggah',s.ditetapkan_pada is null and s.dicalonkan_pada is not null and s.mundur_pada is null and c.hasil_pembiayaan='menunggu' and c.status in ('dikirim','diperiksa'))
 from pmb_private.kip_calon_terdaftar c
 left join pmb_private.kip_portal_pmb k on (k.nik,k.tahun)=(c.nik,c.tahun)
 left join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=c.id
 left join public.program_studi ps on ps.kode=s.prodi_dicalonkan
 where public.calon_pmb_aktif() and c.pengguna_id=auth.uid() and c.mundur_pada is null
  and ((c.hasil_pembiayaan='menunggu' and c.status<>'ditolak') or s.dicalonkan_pada is not null)
 order by c.nomor desc,c.id limit 1
$$;
notify pgrst,'reload schema';
