-- Surat pernyataan KIP yang dicetak calon setelah NIM terbit, ditandatangani,
-- diunggah kembali, lalu diperiksa Admisi. Status surat tidak mengubah NIM.
create table public.dokumen_pernyataan_kip_pmb (
 id uuid primary key default gen_random_uuid(),
 pendaftaran_id uuid not null references public.pendaftaran(id) on delete cascade,
 jenis text not null check (jenis in ('tidak_mundur','mahasiswa','orang_tua')),
 lokasi_berkas text not null,
 nama_asli text not null,
 status text not null default 'menunggu' check (status in ('menunggu','perbaiki','sesuai')),
 catatan text not null default '',
 revisi uuid not null default gen_random_uuid(),
 dikirim_pada timestamptz not null default now(),
 diperiksa_pada timestamptz,
 pemeriksa_id uuid references auth.users(id),
 unique (pendaftaran_id,jenis)
);
create table pmb_private.riwayat_dokumen_pernyataan_kip_pmb (
 id bigint generated always as identity primary key,
 pendaftaran_id uuid not null,
 jenis text not null,
 lokasi_berkas text not null,
 nama_asli text not null,
 status text not null,
 catatan text not null,
 revisi uuid not null,
 dicatat_pada timestamptz not null default now()
);
alter table public.dokumen_pernyataan_kip_pmb enable row level security;
revoke all on public.dokumen_pernyataan_kip_pmb from public,anon,authenticated;
grant select on public.dokumen_pernyataan_kip_pmb to authenticated;
create policy baca_dokumen_pernyataan_kip_pmb on public.dokumen_pernyataan_kip_pmb
for select to authenticated using (public.admin_pmb() or exists (
 select 1 from public.pendaftaran p where p.id=pendaftaran_id
 and p.pengguna_id=(select auth.uid()) and public.calon_pmb_aktif()
));

create function public.data_dokumen_pernyataan_kip_pmb(p_tahun integer default null,p_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;
begin
 if auth.uid() is null then raise exception 'Masuk dahulu' using errcode='42501'; end if;
 if p_id is null and (p_tahun is null or public.admin_pmb() is not true) then
  raise exception 'Daftar surat hanya untuk Admin' using errcode='42501';
 end if;
 if p_id is not null and not (public.admin_pmb() or exists (
  select 1 from public.pendaftaran p where p.id=p_id and p.pengguna_id=auth.uid() and public.calon_pmb_aktif()
 )) then raise exception 'Pendaftaran tidak dapat dibaca' using errcode='42501'; end if;
 select coalesce(jsonb_agg(to_jsonb(b) order by b.nama,b.nomor),'[]'::jsonb) into hasil from (
  select p.id,p.nomor,p.nama,p.asal_sekolah,k.tahun_akademik_mulai as tahun,
   s.jenis_kip,ps.nama as prodi,ps.jenjang,
   n.nim,portal.nomor_kip,a.tempat_lahir,a.tanggal_lahir,a.alamat_tinggal,
   d.jenis_kelamin,coalesce(nullif(btrim(r.nama_ibu),''),nullif(btrim(d.nama_ibu_kandung),'')) as nama_ibu,
   coalesce(nullif(btrim(r.nama_ayah),''),nullif(btrim(d.nama_ayah),'')) as nama_ayah,
   nullif(btrim(r.nama_wali),'') as nama_wali,
   nullif(btrim(r.alamat_ibu),'') as alamat_ibu,nullif(btrim(r.alamat_ayah),'') as alamat_ayah,
   nullif(btrim(r.desa_kelurahan_ibu),'') as desa_ibu,nullif(btrim(r.kabupaten_ibu),'') as kabupaten_ibu,
   nullif(btrim(r.provinsi_ibu),'') as provinsi_ibu,
   m.id as id_tidak_mundur,m.status as status_tidak_mundur,m.catatan as catatan_tidak_mundur,m.revisi as revisi_tidak_mundur,
   h.id as id_mahasiswa,h.status as status_mahasiswa,h.catatan as catatan_mahasiswa,h.revisi as revisi_mahasiswa,
   o.id as id_orang_tua,o.status as status_orang_tua,o.catatan as catatan_orang_tua,o.revisi as revisi_orang_tua
  from public.pendaftaran p
  join public.konfigurasi_pmb k on k.id=p.konfigurasi_id
  join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p.id and s.ditetapkan_pada is not null and s.mundur_pada is null
  join public.penerbitan_nim_pmb n on n.pendaftaran_id=p.id and n.status_nim='berlaku'
  join public.program_studi ps on ps.kode=p.kode_prodi
  left join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id
  left join public.data_kip_pendaftaran d on d.pendaftaran_id=p.id
  left join public.registrasi_lanjutan r on r.pendaftaran_id=p.id
  left join pmb_private.kip_portal_pmb portal on portal.tahun=k.tahun_akademik_mulai and portal.nik=a.nomor_identitas
  left join public.dokumen_pernyataan_kip_pmb m on m.pendaftaran_id=p.id and m.jenis='tidak_mundur'
  left join public.dokumen_pernyataan_kip_pmb h on h.pendaftaran_id=p.id and h.jenis='mahasiswa'
  left join public.dokumen_pernyataan_kip_pmb o on o.pendaftaran_id=p.id and o.jenis='orang_tua'
  where p.status='diterima' and p.mundur_pada is null
   and (p_id is null or p.id=p_id) and (p_tahun is null or k.tahun_akademik_mulai=p_tahun)
 ) b;
 return hasil;
end $$;

create function public.kirim_dokumen_pernyataan_kip_pmb(p_id uuid,p_jenis text,p_lokasi text,p_nama text)
returns void language plpgsql security definer set search_path='' as $$
declare pemilik uuid; lama public.dokumen_pernyataan_kip_pmb%rowtype;
begin
 if p_jenis is null or p_jenis not in ('tidak_mundur','mahasiswa','orang_tua') then raise exception 'Jenis surat tidak valid'; end if;
 select p.pengguna_id into pemilik from public.pendaftaran p
 join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p.id and s.ditetapkan_pada is not null and s.mundur_pada is null
 join public.penerbitan_nim_pmb n on n.pendaftaran_id=p.id and n.status_nim='berlaku'
 where p.id=p_id and p.pengguna_id=auth.uid() and p.status='diterima' and p.mundur_pada is null;
 if pemilik is null or public.calon_pmb_aktif() is not true then raise exception 'Surat belum dapat diunggah' using errcode='42501'; end if;
 if p_lokasi is null or p_nama is null or length(p_nama)>180 then raise exception 'Berkas belum lengkap'; end if;
 perform 1 from public.unggahan_drive_pmb u where u.pengguna_id=pemilik and u.pendaftaran_id is null
  and u.pengunggah_admin_id is null and u.jenis='surat_kip_'||p_jenis
  and u.mime='application/pdf' and u.lokasi_berkas=p_lokasi for update;
 if not found and not exists (select 1 from storage.objects so where so.bucket_id='berkas-pmb'
  and so.name=p_lokasi and starts_with(so.name,pemilik::text||'/surat_kip_'||p_jenis||'/')) then
  raise exception 'Unggahan PDF belum ditemukan';
 end if;
 select * into lama from public.dokumen_pernyataan_kip_pmb
  where pendaftaran_id=p_id and jenis=p_jenis for update;
 if lama.id is not null and lama.status='sesuai' then raise exception 'Surat sudah dinyatakan sesuai'; end if;
 if lama.id is not null then
  insert into pmb_private.riwayat_dokumen_pernyataan_kip_pmb
   (pendaftaran_id,jenis,lokasi_berkas,nama_asli,status,catatan,revisi)
   values(lama.pendaftaran_id,lama.jenis,lama.lokasi_berkas,lama.nama_asli,lama.status,lama.catatan,lama.revisi);
 end if;
 insert into public.dokumen_pernyataan_kip_pmb(pendaftaran_id,jenis,lokasi_berkas,nama_asli)
 values(p_id,p_jenis,p_lokasi,left(p_nama,180))
 on conflict(pendaftaran_id,jenis) do update set lokasi_berkas=excluded.lokasi_berkas,nama_asli=excluded.nama_asli,
  status='menunggu',catatan='',revisi=gen_random_uuid(),dikirim_pada=now(),diperiksa_pada=null,pemeriksa_id=null;
 update public.unggahan_drive_pmb set pendaftaran_id=p_id where lokasi_berkas=p_lokasi and pengguna_id=pemilik;
end $$;

create function public.periksa_dokumen_pernyataan_kip_pmb(p_berkas uuid,p_revisi uuid,p_status text,p_catatan text)
returns void language plpgsql security definer set search_path='' as $$
declare lama public.dokumen_pernyataan_kip_pmb%rowtype;
begin
 if auth.uid() is null or public.admin_pmb() is not true then raise exception 'Hanya Admin yang memeriksa surat' using errcode='42501'; end if;
 if p_status is null or p_status not in ('sesuai','perbaiki') then raise exception 'Status pemeriksaan tidak valid'; end if;
 if p_status='perbaiki' and length(btrim(coalesce(p_catatan,'')))<3 then raise exception 'Isi catatan perbaikan'; end if;
 select * into lama from public.dokumen_pernyataan_kip_pmb where id=p_berkas for update;
 if lama.id is null or lama.revisi is distinct from p_revisi or lama.status<>'menunggu' then
  raise exception 'Surat sudah berubah. Muat ulang.';
 end if;
 insert into pmb_private.riwayat_dokumen_pernyataan_kip_pmb
  (pendaftaran_id,jenis,lokasi_berkas,nama_asli,status,catatan,revisi)
  values(lama.pendaftaran_id,lama.jenis,lama.lokasi_berkas,lama.nama_asli,lama.status,lama.catatan,lama.revisi);
 update public.dokumen_pernyataan_kip_pmb set status=p_status,catatan=left(btrim(coalesce(p_catatan,'')),1000),
  revisi=gen_random_uuid(),diperiksa_pada=now(),pemeriksa_id=auth.uid() where id=p_berkas;
end $$;

revoke all on function public.data_dokumen_pernyataan_kip_pmb(integer,uuid),
 public.kirim_dokumen_pernyataan_kip_pmb(uuid,text,text,text),
 public.periksa_dokumen_pernyataan_kip_pmb(uuid,uuid,text,text) from public,anon;
grant execute on function public.data_dokumen_pernyataan_kip_pmb(integer,uuid),
 public.kirim_dokumen_pernyataan_kip_pmb(uuid,text,text,text),
 public.periksa_dokumen_pernyataan_kip_pmb(uuid,uuid,text,text) to authenticated;
notify pgrst,'reload schema';
