-- Keep the authoritative PDF and reason private; reserve one Drive ID per applicant.
alter table pmb_private.memo_tarif_individual
 add column if not exists drive_id text,
 add column if not exists drive_tersimpan_pada timestamptz;

create or replace function public.memo_khusus_drive(p_id uuid,p_drive text default null,p_selesai boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare m pmb_private.memo_tarif_individual%rowtype;
begin
 select * into m from pmb_private.memo_tarif_individual where pendaftaran_id=p_id for update;
 if not found then raise exception 'Memo biaya khusus belum tersimpan.'; end if;
 if p_drive is not null then
  if p_drive !~ '^[A-Za-z0-9_-]{15,128}$' then raise exception 'ID Drive tidak valid.'; end if;
  if p_selesai and m.drive_id is distinct from p_drive then raise exception 'ID memo tidak sesuai.'; end if;
  update pmb_private.memo_tarif_individual
  set drive_id=coalesce(drive_id,p_drive),
      drive_tersimpan_pada=case when p_selesai then coalesce(drive_tersimpan_pada,now()) else drive_tersimpan_pada end
  where pendaftaran_id=p_id returning * into m;
 elsif p_selesai then raise exception 'ID Drive diperlukan.';
 end if;
 return jsonb_build_object('id',m.drive_id,'tersimpan',m.drive_tersimpan_pada);
end $$;
revoke all on function public.memo_khusus_drive(uuid,text,boolean) from public,anon,authenticated;
grant execute on function public.memo_khusus_drive(uuid,text,boolean) to service_role;
