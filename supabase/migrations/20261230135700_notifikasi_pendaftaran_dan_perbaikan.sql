-- Hanya kejadian baru. Alamat, nama, dan catatan dibaca saat pengiriman.
create table pmb_private.email_calon_pmb(
 id uuid primary key default gen_random_uuid(),
 pendaftaran_id uuid not null references public.pendaftaran(id) on delete cascade,
 jenis text not null check(jenis in ('pendaftaran','koreksi_tahap3','koreksi_kip')),
 berkas_id uuid references public.berkas_pendaftaran(id) on delete cascade,
 revisi uuid not null,
 kunci uuid, percobaan int not null default 0, coba_pada timestamptz not null default now(),
 hasil text check(hasil in ('terkirim','lewati','cek_smtp','gagal')),
 selesai_pada timestamptz,
 unique(jenis,revisi),
 check((jenis='pendaftaran')=(berkas_id is null))
);
alter table pmb_private.email_calon_pmb enable row level security;
revoke all on pmb_private.email_calon_pmb from public,anon,authenticated;
create index email_calon_menunggu on pmb_private.email_calon_pmb(coba_pada) where selesai_pada is null;
create index email_calon_pendaftaran on pmb_private.email_calon_pmb(pendaftaran_id,coba_pada);
create index email_calon_berkas on pmb_private.email_calon_pmb(berkas_id);

-- Nomor revisi mengganti penanda "Baru" tanpa menyimpan catatan pribadi di browser.
create or replace function pmb_private.panduan_kip(p_id uuid)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object(
  'id',c.id,'tautan',nullif(g.tautan,''),'dicalonkan',s.dicalonkan_pada is not null,
  'syarat',coalesce((
   select jsonb_agg(jsonb_build_object(
    'jenis',a.jenis,'nama',a.nama,'keterangan',a.keterangan,'wajib',a.wajib,
    'kategori_kip',a.kategori_kip,'prioritas_kip',a.prioritas_kip,
    'status',case when b.id is null then 'belum_unggah' else coalesce(v.status,'menunggu') end,
    'catatan',case when v.status='perbaiki' then v.catatan end,
    'revisi',case when v.status='perbaiki' then v.revisi end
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

-- Kedua pemicu dijalankan oleh RPC PMB dalam transaksi yang sama.
create function pmb_private.antrikan_email_calon_pmb() returns trigger
language plpgsql security invoker set search_path='' as $$
declare tipe text;
begin
 if tg_table_name='data_awal_pendaftaran' then
  -- KIP memiliki antrean sendiri untuk email berisi panduan, WAG, dan syarat.
  insert into pmb_private.email_calon_pmb(pendaftaran_id,jenis,revisi)
   select p.id,'pendaftaran',p.id from public.pendaftaran p
    where p.id=new.pendaftaran_id and p.status='dikirim'
      and p.rincian_biaya->>'kelompok' is distinct from 'kip'
      and not exists(select 1 from public.data_kip_pendaftaran d where d.pendaftaran_id=p.id)
    on conflict do nothing;
 elsif new.status='perbaiki' then
  tipe:=case when tg_table_name='pemeriksaan_tahap3' then 'koreksi_tahap3' else 'koreksi_kip' end;
  if tg_op='UPDATE' and old.status='perbaiki' and old.catatan=new.catatan then
   -- Klik ulang dengan isi sama tidak mengirim salinan lagi.
   update pmb_private.email_calon_pmb set revisi=new.revisi
    where jenis=tipe and berkas_id=new.berkas_id and revisi=old.revisi;
  else
   insert into pmb_private.email_calon_pmb(pendaftaran_id,jenis,berkas_id,revisi)
    select b.pendaftaran_id,tipe,b.id,new.revisi from public.berkas_pendaftaran b
     where b.id=new.berkas_id on conflict do nothing;
  end if;
 end if;
 return new;
end $$;
revoke all on function pmb_private.antrikan_email_calon_pmb() from public,anon,authenticated;
create trigger email_setelah_daftar_pmb after insert on public.data_awal_pendaftaran
 for each row execute function pmb_private.antrikan_email_calon_pmb();
create trigger email_perbaikan_tahap3 after insert or update on pmb_private.pemeriksaan_tahap3
 for each row when (new.status='perbaiki') execute function pmb_private.antrikan_email_calon_pmb();
create trigger email_perbaikan_kip after insert or update on pmb_private.kip_periksa_berkas_pmb
 for each row when (new.status='perbaiki') execute function pmb_private.antrikan_email_calon_pmb();

-- Hanya pekerja server boleh mengambil isi. Jika status atau dokumen berubah
-- sebelum tugas diproses, batalkan pemberitahuan yang sudah tidak relevan.
create function public.ambil_email_calon_pmb(p_id uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare tugas pmb_private.email_calon_pmb%rowtype; tujuan jsonb; isi jsonb;
begin
 update pmb_private.email_calon_pmb set kunci=gen_random_uuid(),coba_pada=now()+interval '8 minutes',percobaan=percobaan+1
 where id=(select t.id from pmb_private.email_calon_pmb t where (p_id is null or t.pendaftaran_id=p_id)
  and t.selesai_pada is null and t.coba_pada<=now() order by t.coba_pada,t.id for update skip locked limit 1)
 returning * into tugas;
 if not found then return null; end if;

 select jsonb_build_object('nama',p.nama,'nomor',p.nomor,'email',a.email,'jenis',tugas.jenis) into tujuan
 from public.pendaftaran p join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id
 join public.pengguna u on u.id=p.pengguna_id and u.peran='calon' and u.aktif
 where p.id=tugas.pendaftaran_id and p.mundur_pada is null and p.status in ('dikirim','diperiksa','diterima')
  and nullif(trim(a.email),'') is not null;
 if tujuan is not null then
  case tugas.jenis
   when 'pendaftaran' then
    select jsonb_build_object('prodi',concat_ws(' ',ps.jenjang,ps.nama),'biayaDaftar',p.rincian_biaya->'biaya_daftar')
     into isi from public.pendaftaran p join public.program_studi ps on ps.kode=p.kode_prodi
     where p.id=tugas.pendaftaran_id and p.status in ('dikirim','diperiksa')
      and p.rincian_biaya->>'kelompok' is distinct from 'kip'
      and not exists(select 1 from public.data_kip_pendaftaran d where d.pendaftaran_id=p.id);
   when 'koreksi_tahap3' then
    select jsonb_build_object('berkas',a.nama,'jenisBerkas',a.jenis,'catatan',v.catatan) into isi
     from public.berkas_pendaftaran b join pmb_private.pemeriksaan_tahap3 v on v.berkas_id=b.id
     join pmb_private.aturan_berkas_tahap3(tugas.pendaftaran_id) a on a.jenis=b.jenis
     join public.pendaftaran p on p.id=b.pendaftaran_id and p.status='diterima'
     where b.id=tugas.berkas_id and b.pendaftaran_id=tugas.pendaftaran_id
       and v.revisi=tugas.revisi and v.status='perbaiki';
   when 'koreksi_kip' then
    -- Gunakan nama persyaratan tujuan, termasuk saat sumbernya unggahan terdahulu.
    select jsonb_build_object('berkas',x->>'nama','jenisBerkas',x->>'jenis','catatan',x->>'catatan') into isi
     from jsonb_array_elements(pmb_private.panduan_kip(tugas.pendaftaran_id)->'syarat') x
     where x->>'status'='perbaiki' and x->>'revisi'=tugas.revisi::text;
  end case;
 end if;
 return coalesce(tujuan||isi,jsonb_build_object('jenis','lewati'))||jsonb_build_object('id',tugas.id,'kunci',tugas.kunci);
end $$;

create function public.selesaikan_email_calon_pmb(p_id uuid,p_kunci uuid,p_hasil text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_hasil is null or p_hasil not in ('terkirim','lewati','cek_smtp','gagal') then raise exception 'Hasil tugas tidak dikenal'; end if;
 update pmb_private.email_calon_pmb set kunci=null,hasil=p_hasil,
  selesai_pada=case when p_hasil<>'gagal' or percobaan>=10 then now() end,
  coba_pada=now()+make_interval(mins=>least(60,power(2,least(percobaan-1,6))::int))
 where id=p_id and kunci=p_kunci and selesai_pada is null;
 return found;
end $$;
revoke all on function public.ambil_email_calon_pmb(uuid),public.selesaikan_email_calon_pmb(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.ambil_email_calon_pmb(uuid),public.selesaikan_email_calon_pmb(uuid,uuid,text) to service_role;

-- Jadwal tetap berjalan saat hanya email yang menunggu dan calon telah keluar dari aplikasi.
create or replace function pmb_private.jalankan_jadwal_drive_pmb()
returns void language plpgsql security definer set search_path='' as $$
declare v_url text;v_token text;
begin
 if not exists(select 1 from public.antrean_penataan_drive_pmb q
  where (q.status='menunggu' and q.coba_pada<=now())
   or (q.status='diproses' and q.terkunci_sampai<now())) and not exists(
   select 1 from pmb_private.tugas_kip where selesai_pada is null and coba_pada<=now()
  ) and not exists(
   select 1 from pmb_private.email_calon_pmb where selesai_pada is null and coba_pada<=now()
  ) then return; end if;
 select decrypted_secret into v_url from vault.decrypted_secrets where name='pmb_drive_worker_url';
 select decrypted_secret into v_token from vault.decrypted_secrets where name='pmb_drive_worker_token';
 if v_url is null or v_token is null then raise exception 'Pekerja Drive belum dikonfigurasi'; end if;
 perform net.http_post(url=>v_url,headers=>jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||v_token),body=>'{}'::jsonb,timeout_milliseconds=>10000);
end $$;
revoke all on function pmb_private.jalankan_jadwal_drive_pmb() from public,anon,authenticated;

-- Penerimaan PMB, terpisah dari penetapan beasiswa. Surat yang telah tercatat
-- sebelum migrasi tidak diantrekan ulang dan tetap dapat diproses manual.
alter table public.surat_penerimaan_pmb add column otomatis_pmb boolean not null default false;
create or replace function public.antrikan_surat_penerimaan_pmb() returns trigger
language plpgsql security definer set search_path='' as $$
declare kip boolean; reguler boolean;
begin
 if new.status='diterima' and old.status is distinct from 'diterima' then
  kip:=new.mundur_pada is null and new.hasil_pembiayaan is not distinct from 'lolos'
   and new.rincian_biaya->>'kelompok' is not distinct from 'kip'
   and exists(select 1 from pmb_private.kip_seleksi_pmb s where s.pendaftaran_id=new.id
     and s.ditetapkan_pada is not null and s.mundur_pada is null and s.prodi_dicalonkan=new.kode_prodi);
  reguler:=new.mundur_pada is null
   and (new.rincian_biaya->>'kelompok' is distinct from 'kip' or new.hasil_pembiayaan is not distinct from 'tidak_lolos')
   and exists(select 1 from public.pengguna u join public.data_awal_pendaftaran a on a.pendaftaran_id=new.id
    where u.id=new.pengguna_id and u.peran='calon' and u.aktif and nullif(trim(a.email),'') is not null);
  insert into public.surat_penerimaan_pmb(pendaftaran_id,otomatis_kip,otomatis_pmb) values(new.id,kip,reguler)
   on conflict(pendaftaran_id) do nothing;
  if found and (kip or reguler) then
   insert into public.antrean_penataan_drive_pmb as a(pendaftaran_id) values(new.id)
    on conflict(pendaftaran_id) do update set versi=a.versi+1,
     status=case when a.status='diproses' then 'diproses' else 'menunggu' end,
     coba_pada=now(),percobaan=0,galat=null,diperbarui_pada=now();
  end if;
 end if;
 return new;
end $$;
revoke all on function public.antrikan_surat_penerimaan_pmb() from public,anon,authenticated;
notify pgrst,'reload schema';
