-- Pendaftaran → pencalonan KIP → registrasi. Selalu rujuk ID berkas asli.
-- Berkas khusus yang diunggah kemudian (termasuk perbaikan) lebih diutamakan.
create function pmb_private.padanan_berkas_pmb(p_id uuid, p_tahap integer)
returns table(jenis text,berkas_id uuid,mime text)
language sql stable security invoker set search_path='' as $$
 select m.tujuan,b.id,coalesce(u.mime,o.metadata->>'mimetype')
 from (values
  (4,'rapor','kip_pasca_rapor'),
  (4,'ijazah_skl','kip_pasca_ijazah_skl'),
  (4,'bukti_desil','kip_pasca_desil'),
  (4,'prestasi','kip_pasca_prestasi'),
  (3,'kip_pasca_kk','kartu_keluarga'),
  (3,'kip_pasca_ktp','ktp')
 ) m(tahap,asal,tujuan)
 join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p_id
 join pmb_private.aturan_berkas_kip(p_id) a on a.jenis=case when m.tahap=4 then m.tujuan else m.asal end
 join public.berkas_pendaftaran b on b.pendaftaran_id=p_id and b.jenis=m.asal
 left join public.unggahan_drive_pmb u on u.lokasi_berkas=b.lokasi_berkas and u.pendaftaran_id=b.pendaftaran_id and u.jenis=b.jenis
 left join storage.objects o on o.bucket_id='berkas-pmb' and o.name=b.lokasi_berkas
 left join pmb_private.kip_periksa_berkas_pmb v on v.berkas_id=b.id
 where m.tahap=p_tahap and s.mundur_pada is null
  and not exists(select 1 from public.berkas_pendaftaran d where d.pendaftaran_id=p_id and d.jenis=m.tujuan)
  and (
   (m.tahap=4 and coalesce(u.mime,o.metadata->>'mimetype')='application/pdf'
     and 'application/pdf'=any(a.format_berkas) and (s.ditetapkan_pada is null or v.status='sesuai'))
   or (m.tahap=3 and v.status='sesuai' and s.ditetapkan_pada is not null)
  )
$$;
revoke all on function pmb_private.padanan_berkas_pmb(uuid,integer) from public,anon,authenticated;

-- Pencalonan tetap memerlukan pemeriksaan Admin, termasuk PDF dari pendaftaran.
create or replace function public.berkas_pencalonan_kip_pmb(p_id uuid)
returns table(jenis text,nama text,keterangan text,format_berkas text[],wajib boolean,berkas_id uuid,
 nama_asli text,lokasi_berkas text,status text,catatan text,revisi uuid,kategori_kip text,prioritas_kip integer)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.admin_pmb() and not (public.calon_pmb_aktif() and exists(
  select 1 from public.pendaftaran p where p.id=p_id and p.pengguna_id=auth.uid()
 )) then raise exception 'Pendaftaran tidak tersedia'; end if;
 return query select a.jenis,a.nama,a.keterangan,a.format_berkas,a.wajib,b.id,b.nama_asli,b.lokasi_berkas,
  case when b.id is null then 'belum_unggah' else coalesce(v.status,'menunggu') end,coalesce(v.catatan,''),coalesce(v.revisi,b.id),
  a.kategori_kip,a.prioritas_kip
 from pmb_private.aturan_berkas_kip(p_id) a
 left join pmb_private.padanan_berkas_pmb(p_id,4) x on x.jenis=a.jenis
 left join public.berkas_pendaftaran b on b.pendaftaran_id=p_id and (b.jenis=a.jenis or b.id=x.berkas_id)
 left join pmb_private.kip_periksa_berkas_pmb v on v.berkas_id=b.id
 order by a.urutan,a.nama;
end $$;

create or replace function pmb_private.panduan_kip(p_id uuid)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object(
  'id',c.id,'tautan',nullif(g.tautan,''),'dicalonkan',s.dicalonkan_pada is not null,
  'syarat',coalesce((
   select jsonb_agg(jsonb_build_object(
    'jenis',a.jenis,'nama',a.nama,'keterangan',a.keterangan,'wajib',a.wajib,
    'kategori_kip',a.kategori_kip,'prioritas_kip',a.prioritas_kip,
    'status',case when b.id is null then 'belum_unggah' else coalesce(v.status,'menunggu') end,
    'catatan',case when v.status='perbaiki' then v.catatan end
   ) order by a.urutan,a.nama)
   from public.persyaratan_pmb a
   left join pmb_private.padanan_berkas_pmb(c.id,4) x on x.jenis=a.jenis
   left join public.berkas_pendaftaran b on s.dicalonkan_pada is not null and b.pendaftaran_id=c.id
    and (b.jenis=a.jenis or b.id=x.berkas_id)
   left join pmb_private.kip_periksa_berkas_pmb v on v.berkas_id=b.id
   where a.tahap=4 and a.aktif and a.konfigurasi_id=case when s.dicalonkan_pada is not null then s.versi_berkas
    else coalesce((select k.id from public.konfigurasi_pmb k where k.kelompok_periode_id=c.kelompok_periode_id
       and k.status='terbit' order by k.terbit_pada desc nulls last limit 1),c.konfigurasi_id) end
  ),'[]'::jsonb))
 from pmb_private.kip_calon_terdaftar c
 join public.pendaftaran p on p.id=c.id
 left join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=c.id
 left join public.grup_kip_pmb g on g.tahun=c.tahun
 where c.id=p_id and c.mundur_pada is null and s.mundur_pada is null and s.ditetapkan_pada is null
  and c.status in ('dikirim','diperiksa') and c.hasil_pembiayaan='menunggu'
  and p.rincian_biaya->>'verifikasi_tarif_kip' is distinct from 'menunggu'
$$;

-- Perbaikan memakai kode khusus KIP sehingga dokumen pendaftaran tetap utuh.
create or replace function public.aturan_unggah_kip_pmb(p_id uuid,p_pemilik uuid,p_jenis text)
returns table(nama text,format_berkas text[]) language sql stable security definer set search_path='' as $$
 select a.nama,a.format_berkas from public.pendaftaran p
 join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p.id
 cross join lateral pmb_private.aturan_berkas_kip(p.id) a
 where p.id=p_id and p.pengguna_id=p_pemilik and a.jenis=p_jenis
   and p.status in ('dikirim','diperiksa') and p.hasil_pembiayaan='menunggu'
   and p.mundur_pada is null and s.ditetapkan_pada is null and s.mundur_pada is null
   and not exists(
    select 1 from pmb_private.padanan_berkas_pmb(p_id,4) x
    left join pmb_private.kip_periksa_berkas_pmb v on v.berkas_id=x.berkas_id
    where x.jenis=p_jenis and v.status is distinct from 'perbaiki'
   )
$$;

create or replace function public.periksa_berkas_pencalonan_kip_pmb(p_id uuid,p_berkas uuid,p_revisi uuid,p_status text,p_catatan text)
returns void language plpgsql security definer set search_path='' as $$
declare catatan_baru text:=trim(coalesce(p_catatan,''));
begin
 if not public.admin_pmb() then raise exception 'Pemeriksaan hanya untuk Admin aktif'; end if;
 if p_status is null or p_status not in ('sesuai','perbaiki') or length(catatan_baru)>1000
    or (p_status='perbaiki' and length(catatan_baru)<3) then raise exception 'Isi catatan perbaikan antara 3 dan 1.000 karakter'; end if;
 perform 1 from public.pendaftaran p join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p.id
 where p.id=p_id and p.status in ('dikirim','diperiksa') and p.hasil_pembiayaan='menunggu'
  and p.mundur_pada is null and s.dicalonkan_pada is not null and s.ditetapkan_pada is null and s.mundur_pada is null for update of p;
 if not found then raise exception 'Pemeriksaan berkas KIP telah ditutup'; end if;
 if not exists(select 1 from public.berkas_pencalonan_kip_pmb(p_id) b
   where b.berkas_id=p_berkas and b.revisi=p_revisi
 ) then raise exception 'Berkas sudah berubah. Muat ulang sebelum memeriksa'; end if;
 insert into pmb_private.kip_periksa_berkas_pmb(berkas_id,status,catatan) values(p_berkas,p_status,catatan_baru)
 on conflict(berkas_id) do update set status=excluded.status,catatan=excluded.catatan,revisi=gen_random_uuid();
end $$;

-- Pilihan aturan Tahap 3 tetap mengikuti versi pendaftaran dan aturan paling spesifik.
create function pmb_private.rincian_berkas_tahap3(p_id uuid)
returns table(aturan public.persyaratan_pmb,dari_kip uuid)
language sql stable security invoker set search_path='' as $$
 select distinct on(r.jenis) r,x.berkas_id
 from public.pendaftaran p
 join public.program_studi ps on ps.kode=p.kode_prodi
 join public.persyaratan_pmb r on r.konfigurasi_id=p.konfigurasi_id and r.tahap=3 and r.aktif
 left join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id
 left join public.paket_biaya_pmb paket on paket.id=p.paket_biaya_id
 left join pmb_private.padanan_berkas_pmb(p_id,3) x on x.jenis=r.jenis and x.mime=any(r.format_berkas)
 where p.id=p_id
  and (r.jenjang is null or r.jenjang=ps.jenjang)
  and (r.jalur is null or r.jalur=coalesce(a.jalur_masuk,paket.jalur,'non_rpl'))
  and (r.kelompok is null or r.kelompok=coalesce(paket.kelompok,'reguler'))
  and (r.kelas is null or r.kelas=coalesce(paket.kelas,'reguler'))
  and (r.dasar_seleksi is null or r.dasar_seleksi=p.dasar_seleksi)
  and (r.kode_prodi is null or r.kode_prodi=p.kode_prodi)
  and (r.paket_id is null or r.paket_id=p.paket_biaya_id)
  and (r.klaim_s2 is null or r.klaim_s2=p.klaim_biaya_s2)
 order by r.jenis,
  num_nonnulls(r.paket_id,r.kode_prodi,r.jenjang,r.jalur,r.kelompok,r.kelas,r.dasar_seleksi,r.klaim_s2) desc,
  r.urutan,r.id
$$;
revoke all on function pmb_private.rincian_berkas_tahap3(uuid) from public,anon,authenticated;

-- Hanya persyaratan yang belum dipenuhi melalui KIP yang boleh diunggah,
-- diperiksa dan divalidasi lagi saat menyimpan registrasi atau aktivasi.
create or replace function pmb_private.aturan_berkas_tahap3(p_id uuid)
returns setof public.persyaratan_pmb language sql stable set search_path='' as $$
 select (r.aturan).* from pmb_private.rincian_berkas_tahap3(p_id) r where r.dari_kip is null
$$;

-- Berkas terverifikasi tetap terlihat dan dapat dibuka. Revisi NULL menandakan hanya baca.
create or replace function public.berkas_tahap3_pmb(p_id uuid)
returns table(jenis text,nama text,keterangan text,format_berkas text[],wajib boolean,
 berkas_id uuid,nama_asli text,lokasi_berkas text,status text,catatan text,revisi uuid)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.admin_pmb() and not (
  public.calon_pmb_aktif() and exists(select 1 from public.pendaftaran p where p.id=p_id and p.pengguna_id=auth.uid())
 ) then raise exception 'Pendaftaran tidak tersedia'; end if;

 return query select a.jenis,a.nama,a.keterangan,a.format_berkas,a.wajib,
  b.id,b.nama_asli,b.lokasi_berkas,
  case when b.id is null then 'belum_unggah' when r.dari_kip is not null then 'sesuai' else coalesce(v.status,'menunggu') end,
  coalesce(v.catatan,''),case when r.dari_kip is null then coalesce(v.revisi,b.id) end
 from pmb_private.rincian_berkas_tahap3(p_id) r
 cross join lateral (select (r.aturan).*) a
 left join public.berkas_pendaftaran b on b.pendaftaran_id=p_id and (b.jenis=a.jenis or b.id=r.dari_kip)
 left join pmb_private.pemeriksaan_tahap3 v on v.berkas_id=b.id
 order by a.urutan,a.nama;
end $$;

create or replace function public.antrean_berkas_tahap3_pmb(p_cari text default '',p_offset integer default 0,p_semua boolean default false)
returns table(id uuid,nomor text,nama text,prodi text,menunggu bigint,perbaiki bigint,sesuai bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.admin_pmb() then raise exception 'Antrean hanya untuk Admin aktif'; end if;
 return query
 with calon as (
  select p.id,p.nomor,p.nama,p.kode_prodi,r.diperbarui_pada
  from public.pendaftaran p join public.registrasi_lanjutan r on r.pendaftaran_id=p.id
  where p.status='diterima' and p.mundur_pada is null
   and strpos(lower(p.nomor||' '||p.nama||' '||p.kode_prodi),lower(left(trim(coalesce(p_cari,'')),100)))>0
 ), ringkas as (
  select c.id,c.nomor,c.nama,c.kode_prodi,c.diperbarui_pada,
   count(*) filter(where b.status='menunggu') as menunggu,
   count(*) filter(where b.status='perbaiki') as perbaiki,
   count(*) filter(where b.status='sesuai') as sesuai
  from calon c
  join lateral public.berkas_tahap3_pmb(c.id) b on b.berkas_id is not null
  group by c.id,c.nomor,c.nama,c.kode_prodi,c.diperbarui_pada
 )
 select r.id,r.nomor,r.nama,coalesce(ps.nama,r.kode_prodi),r.menunggu,r.perbaiki,r.sesuai
 from ringkas r left join public.program_studi ps on ps.kode=r.kode_prodi
 where p_semua or r.menunggu>0
 order by r.diperbarui_pada desc,r.id
 limit 21 offset greatest(coalesce(p_offset,0),0);
end $$;
