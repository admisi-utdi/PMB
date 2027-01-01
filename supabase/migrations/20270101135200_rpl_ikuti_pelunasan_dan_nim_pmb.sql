-- Catat peristiwa otomatis meskipun berasal dari proses Keuangan tanpa sesi pengguna.
alter table pmb_private.rpl_riwayat
  alter column pengguna_id drop not null,
  add constraint rpl_riwayat_aktor_otomatis check
    (pengguna_id is not null or tindakan = 'sinkron_registrasi_otomatis');

create function pmb_private.rpl_ikuti_registrasi(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare
  j record;
  tujuan text;
begin
  select id,status into j from pmb_private.rpl_pengajuan
    where pendaftaran_id=p_id and status in ('tagihan_registrasi','lunas') for update;
  if not found then return; end if;
  if exists (select 1 from public.penerbitan_nim_pmb
      where pendaftaran_id=p_id and status_nim='berlaku' and diterbitkan_pada is not null) then
    tujuan:='nim_terbit';
  elsif j.status='tagihan_registrasi' and (
    exists (select 1 from public.tagihan
      where pendaftaran_id=p_id and jenis='kuliah_pertama' and aktif and status='lunas')
    or exists (select 1 from public.pendaftaran p where p.id=p_id and p.status='diterima'
      and (p.rincian_biaya->>'tagihan_pertama')::numeric=0 and not exists
        (select 1 from public.tagihan where pendaftaran_id=p.id and jenis='kuliah_pertama' and aktif))
  ) then
    tujuan:='lunas';
  else return;
  end if;
  update pmb_private.rpl_pengajuan set status=tujuan where id=j.id;
  insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
    values(j.id,(select id from public.pengguna where id=auth.uid()),'sinkron_registrasi_otomatis',
      jsonb_build_object('dari',j.status,'ke',tujuan));
end $$;

create function pmb_private.rpl_perubahan_registrasi() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  perform pmb_private.rpl_ikuti_registrasi(new.pendaftaran_id);
  return null;
end $$;

revoke all on function pmb_private.rpl_ikuti_registrasi(uuid), pmb_private.rpl_perubahan_registrasi()
  from public,anon,authenticated;

create trigger rpl_pelunasan_registrasi after insert or update of status,aktif,jenis on public.tagihan
  for each row when (new.jenis='kuliah_pertama' and new.aktif and new.status='lunas')
  execute function pmb_private.rpl_perubahan_registrasi();
create trigger rpl_penerbitan_nim after insert or update of status_nim,diterbitkan_pada on public.penerbitan_nim_pmb
  for each row when (new.status_nim='berlaku' and new.diterbitkan_pada is not null)
  execute function pmb_private.rpl_perubahan_registrasi();
create trigger rpl_mulai_registrasi after insert or update of status on pmb_private.rpl_pengajuan
  for each row when (new.status='tagihan_registrasi')
  execute function pmb_private.rpl_perubahan_registrasi();

select pmb_private.rpl_ikuti_registrasi(pendaftaran_id)
  from pmb_private.rpl_pengajuan where status in ('tagihan_registrasi','lunas')
  order by pendaftaran_id;
