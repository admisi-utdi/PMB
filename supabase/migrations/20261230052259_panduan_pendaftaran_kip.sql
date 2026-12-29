-- Tautan undangan tidak ikut CMS publik. Calon hanya melihat grup untuk tahun pendaftarannya.
create table public.grup_kip_pmb(
 tahun integer primary key check(tahun between 2000 and 2099),
 tautan text not null check(tautan='' or tautan ~ '^https://chat[.]whatsapp[.]com/[A-Za-z0-9_-]{8,128}([?][A-Za-z0-9_=&%-]{1,180})?$')
);
alter table public.grup_kip_pmb enable row level security;
revoke all on public.grup_kip_pmb from public,anon,authenticated;
grant select,insert,update on public.grup_kip_pmb to authenticated;
create policy grup_kip_admin on public.grup_kip_pmb for all to authenticated
 using ((select public.admin_pmb())) with check ((select public.admin_pmb()));

-- Sebelum pencalonan, pratinjau menggunakan versi terbit yang akan dipilih saat pencalonan.
-- Sesudahnya, ikuti versi terkunci yang sama dengan pemeriksaan berkas.
create function pmb_private.panduan_kip(p_id uuid)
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
   left join public.berkas_pendaftaran b on s.dicalonkan_pada is not null and b.pendaftaran_id=c.id and b.jenis=a.jenis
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
revoke all on function pmb_private.panduan_kip(uuid) from public,anon,authenticated;

create function pmb_private.panduan_kip_calon_pmb(p_id uuid)
returns jsonb language sql stable security definer set search_path='' as $$
 select pmb_private.panduan_kip(p.id) from public.pendaftaran p
 where auth.uid() is not null and public.calon_pmb_aktif() and p.pengguna_id=auth.uid() and p.id=p_id
$$;
create function public.panduan_kip_calon_pmb(p_id uuid)
returns jsonb language sql stable security invoker set search_path=''
return pmb_private.panduan_kip_calon_pmb(p_id);
revoke all on function pmb_private.panduan_kip_calon_pmb(uuid),public.panduan_kip_calon_pmb(uuid) from public,anon;
grant execute on function pmb_private.panduan_kip_calon_pmb(uuid),public.panduan_kip_calon_pmb(uuid) to authenticated;

-- Satu email per pendaftaran baru. Berkas lama baru boleh dibersihkan setelah transaksi pengganti berhasil.
create table pmb_private.tugas_kip(
 id uuid primary key default gen_random_uuid(),
 pendaftaran_id uuid not null references public.pendaftaran(id) on delete cascade,
 lokasi_lama text not null default '', -- kosong untuk email
 jenis text,
 coba_pada timestamptz not null default now(), kunci uuid, percobaan integer not null default 0,
 selesai_pada timestamptz,
 unique(pendaftaran_id,lokasi_lama)
);
alter table pmb_private.tugas_kip enable row level security;
revoke all on pmb_private.tugas_kip from public,anon,authenticated;
create index tugas_kip_menunggu on pmb_private.tugas_kip(coba_pada) where selesai_pada is null;
create unique index tugas_kip_lokasi on pmb_private.tugas_kip(lokasi_lama) where lokasi_lama<>'';

create function pmb_private.jadwalkan_kip() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='data_kip_pendaftaran' then
  insert into pmb_private.tugas_kip(pendaftaran_id) values(new.pendaftaran_id) on conflict do nothing;
 elsif starts_with(new.jenis,'kip_pasca_') then
  -- Lokasi yang sudah diganti tidak boleh dipasang kembali saat pekerja berjalan.
  if exists(select 1 from pmb_private.tugas_kip where lokasi_lama=new.lokasi_berkas and lokasi_lama<>'') then
   raise exception 'Pilih unggahan baru untuk mengganti berkas KIP.';
  end if;
  if tg_op='UPDATE' and old.lokasi_berkas is distinct from new.lokasi_berkas and old.jenis=new.jenis
     and old.pendaftaran_id=new.pendaftaran_id and exists(
      select 1 from pmb_private.kip_periksa_berkas_pmb v where v.berkas_id=old.id and v.status='perbaiki'
     ) then
   insert into pmb_private.tugas_kip(pendaftaran_id,jenis,lokasi_lama)
    values(old.pendaftaran_id,old.jenis,old.lokasi_berkas) on conflict do nothing;
  end if;
 end if;
 return new;
end $$;
revoke all on function pmb_private.jadwalkan_kip() from public,anon,authenticated;
create trigger email_setelah_daftar_kip after insert on public.data_kip_pendaftaran
 for each row execute function pmb_private.jadwalkan_kip();
create trigger ganti_pdf_kip after insert or update of lokasi_berkas on public.berkas_pendaftaran
 for each row execute function pmb_private.jadwalkan_kip();

-- Kunci mencegah pemicu dari browser dan jadwal berkala memproses tugas yang sama.
create function public.ambil_tugas_kip_pmb(p_id uuid default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare tugas pmb_private.tugas_kip%rowtype; hasil jsonb; pemilik uuid; file_id text;
begin
 update pmb_private.tugas_kip set kunci=gen_random_uuid(),coba_pada=now()+interval '8 minutes',percobaan=percobaan+1
 where id=(select t.id from pmb_private.tugas_kip t where (p_id is null or t.pendaftaran_id=p_id)
  and t.selesai_pada is null and t.coba_pada<=now() order by t.coba_pada for update skip locked limit 1)
 returning * into tugas;
 if not found then return null; end if;
 if tugas.lokasi_lama='' then
  select jsonb_build_object('aksi','email','email',a.email,'nomor',p.nomor,'nama',p.nama,
   'panduan',pmb_private.panduan_kip(p.id)) into hasil
  from public.pendaftaran p join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id
  join public.pengguna u on u.id=p.pengguna_id and u.peran='calon' and u.aktif
  where p.id=tugas.pendaftaran_id;
  if hasil->>'panduan' is null then hasil:=null; end if;
 else
  select p.pengguna_id into pemilik from public.pendaftaran p
   join public.berkas_pendaftaran b on b.pendaftaran_id=p.id and b.jenis=tugas.jenis
   where p.id=tugas.pendaftaran_id and b.lokasi_berkas<>tugas.lokasi_lama
    and not exists(select 1 from public.berkas_pendaftaran x where x.lokasi_berkas=tugas.lokasi_lama);
  if pemilik is not null then
   select u.id_drive into file_id from public.unggahan_drive_pmb u where u.pendaftaran_id=tugas.pendaftaran_id
    and u.pengguna_id=pemilik and u.jenis=tugas.jenis and u.lokasi_berkas=tugas.lokasi_lama
    and u.lokasi_berkas=pemilik::text||'/drive/'||u.id_drive;
   if file_id is not null then hasil:=jsonb_build_object('aksi','drive','file',file_id);
   elsif starts_with(tugas.lokasi_lama,pemilik::text||'/'||tugas.jenis||'/') then
    hasil:=jsonb_build_object('aksi','storage','file',tugas.lokasi_lama);
   end if;
  end if;
 end if;
 return coalesce(hasil,jsonb_build_object('aksi','lewati'))||jsonb_build_object('id',tugas.id,'kunci',tugas.kunci);
end $$;
create function public.selesaikan_tugas_kip_pmb(p_id uuid,p_kunci uuid,p_berhasil boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update pmb_private.tugas_kip set kunci=null,selesai_pada=case when p_berhasil then now() end,
  coba_pada=now()+make_interval(mins=>least(60,power(2,least(percobaan-1,6))::int))
 where id=p_id and kunci=p_kunci and selesai_pada is null;
 return found;
end $$;
revoke all on function public.ambil_tugas_kip_pmb(uuid),public.selesaikan_tugas_kip_pmb(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.ambil_tugas_kip_pmb(uuid),public.selesaikan_tugas_kip_pmb(uuid,uuid,boolean) to service_role;

-- Gunakan jadwal yang sama meskipun sesi calon telah ditutup atau hanya email yang perlu diulang.
create or replace function pmb_private.jalankan_jadwal_drive_pmb()
returns void language plpgsql security definer set search_path='' as $$
declare v_url text;v_token text;
begin
 if not exists(select 1 from public.antrean_penataan_drive_pmb q
  where (q.status='menunggu' and q.coba_pada<=now())
   or (q.status='diproses' and q.terkunci_sampai<now())) and not exists(
   select 1 from pmb_private.tugas_kip where selesai_pada is null and coba_pada<=now()
  ) then return; end if;
 select decrypted_secret into v_url from vault.decrypted_secrets where name='pmb_drive_worker_url';
 select decrypted_secret into v_token from vault.decrypted_secrets where name='pmb_drive_worker_token';
 if v_url is null or v_token is null then raise exception 'Pekerja Drive belum dikonfigurasi'; end if;
 perform net.http_post(url=>v_url,headers=>jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||v_token),body=>'{}'::jsonb,timeout_milliseconds=>10000);
end $$;
revoke all on function pmb_private.jalankan_jadwal_drive_pmb() from public,anon,authenticated;
