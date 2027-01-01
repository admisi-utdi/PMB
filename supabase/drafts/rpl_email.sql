-- DRAF: pemberitahuan calon melalui pekerja email PMB, tanpa alamat dari browser.
begin;
create table pmb_private.rpl_email (
 id uuid primary key default gen_random_uuid(),
 riwayat_id uuid not null unique references pmb_private.rpl_riwayat(id),
 pengajuan_id uuid not null references pmb_private.rpl_pengajuan(id),
 jenis text not null check(jenis in ('perbaikan_berkas','hasil_asesmen','tagihan_registrasi')),
 kunci uuid, percobaan integer not null default 0,
 coba_pada timestamptz not null default now(), selesai_pada timestamptz,
 hasil text check(hasil in ('terkirim','lewati','cek_smtp','gagal'))
);
alter table pmb_private.rpl_email enable row level security;
revoke all on pmb_private.rpl_email from public,anon,authenticated,service_role;
create index rpl_email_menunggu on pmb_private.rpl_email(coba_pada) where selesai_pada is null;

create function pmb_private.rpl_antrikan_email() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_jenis text;
begin
 v_jenis:=case when new.tindakan='minta_perbaikan' then 'perbaikan_berkas'
  when new.tindakan='sampaikan_hasil' then 'hasil_asesmen'
  when new.tindakan='terbitkan_tagihan' then 'tagihan_registrasi' end;
 if v_jenis is not null then
  insert into pmb_private.rpl_email(riwayat_id,pengajuan_id,jenis) values(new.id,new.pengajuan_id,v_jenis);
 end if;
 return new;
end $$;
revoke all on function pmb_private.rpl_antrikan_email() from public,anon,authenticated;
create trigger rpl_email_peristiwa after insert on pmb_private.rpl_riwayat
 for each row execute function pmb_private.rpl_antrikan_email();

create function public.rpl_ambil_email(p_pengajuan uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_tugas pmb_private.rpl_email%rowtype; v_isi jsonb;
begin
 update pmb_private.rpl_email set kunci=gen_random_uuid(),coba_pada=now()+interval '8 minutes',percobaan=percobaan+1
 where id=(select e.id from pmb_private.rpl_email e where (p_pengajuan is null or e.pengajuan_id=p_pengajuan)
  and e.selesai_pada is null and e.coba_pada<=now() order by e.coba_pada,e.id for update skip locked limit 1)
 returning * into v_tugas;
 if not found then return null; end if;
 select jsonb_build_object('id',v_tugas.id,'kunci',v_tugas.kunci,'jenis',v_tugas.jenis,
  'nama',p.nama,'nomor',p.nomor,'email',a.email) into v_isi
 from pmb_private.rpl_pengajuan j
 join public.pendaftaran p on p.id=j.pendaftaran_id
 join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id
 join public.pengguna u on u.id=j.pengguna_id and u.peran='calon' and u.aktif
 where j.id=v_tugas.pengajuan_id and nullif(btrim(a.email),'') is not null
  and ((v_tugas.jenis='perbaikan_berkas' and j.status='revisi_berkas')
   or (v_tugas.jenis='hasil_asesmen' and j.status='menunggu_tanggapan')
   or (v_tugas.jenis='tagihan_registrasi' and j.status in ('tagihan_registrasi','lunas','nim_terbit')));
 return coalesce(v_isi,jsonb_build_object('id',v_tugas.id,'kunci',v_tugas.kunci,'jenis','lewati'));
end $$;
create function public.rpl_selesaikan_email(p_id uuid,p_kunci uuid,p_hasil text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_hasil is null or p_hasil not in ('terkirim','lewati','cek_smtp','gagal') then
  raise exception 'Hasil tugas tidak dikenal'; end if;
 update pmb_private.rpl_email set kunci=null,hasil=p_hasil,
  selesai_pada=case when p_hasil<>'gagal' or percobaan>=10 then now() end,
  coba_pada=now()+make_interval(mins=>least(60,power(2,least(percobaan-1,6))::int))
 where id=p_id and kunci=p_kunci and selesai_pada is null;
 return found;
end $$;
revoke all on function public.rpl_ambil_email(uuid),public.rpl_selesaikan_email(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.rpl_ambil_email(uuid),public.rpl_selesaikan_email(uuid,uuid,text) to service_role;
commit;
