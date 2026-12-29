alter table public.tagihan add column divalidasi_pada timestamptz,
 add column metode_pelunasan text check(metode_pelunasan in('manual','va','pengalihan'));
-- Tampilan tagihan aktif tetap memuat kolom tambahan.
create or replace view public.tagihan_aktif_pmb with(security_invoker=true) as select * from public.tagihan where aktif;
update public.tagihan t set divalidasi_pada=a.dicatat_pada,metode_pelunasan='manual'
from (select distinct on(tagihan_id) tagihan_id,tindakan,dicatat_pada from public.riwayat_verifikasi_pembayaran_pmb order by tagihan_id,urutan desc) a
where t.id=a.tagihan_id and t.status='lunas' and a.tindakan='verifikasi_manual';
update public.tagihan t set divalidasi_pada=(select max(r.dibuat_pada) from public.rekonsiliasi_penerimaan_pmb r
 where r.pendaftaran_id=t.pendaftaran_id and exists(select 1 from jsonb_array_elements(r.tagihan_baru) b where b->>'id'=t.id::text)),metode_pelunasan='pengalihan'
where t.status='lunas' and t.nominal>0 and t.kredit_pengalihan=t.nominal;

create table pmb_private.aktivitas_menu_pmb(
 id bigint generated always as identity primary key,jenis text not null check(jenis in('pendaftar','pembayaran')),
 pendaftaran_id uuid not null references public.pendaftaran(id) on delete cascade,
 tagihan_id uuid references public.tagihan(id) on delete cascade,pelaku_id uuid,
 dibuat_pada timestamptz not null default now()
);
create table pmb_private.aktivitas_menu_dibaca(
 pengguna_id uuid not null references public.pengguna(id) on delete cascade,
 aktivitas_id bigint not null references pmb_private.aktivitas_menu_pmb(id) on delete cascade,
 primary key(pengguna_id,aktivitas_id)
);
create index aktivitas_menu_jenis_id on pmb_private.aktivitas_menu_pmb(jenis,id);
alter table pmb_private.aktivitas_menu_pmb enable row level security;
alter table pmb_private.aktivitas_menu_dibaca enable row level security;
revoke all on pmb_private.aktivitas_menu_pmb,pmb_private.aktivitas_menu_dibaca from public,anon,authenticated;

create function public.badge_menu_petugas_pmb(p_baca text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare hasil jsonb;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas aktif'; end if;
 if p_baca is not null and p_baca not in('pendaftar','pembayaran') then raise exception 'Menu tidak valid'; end if;
 if p_baca is not null then
  insert into pmb_private.aktivitas_menu_dibaca(pengguna_id,aktivitas_id)
  select auth.uid(),id from pmb_private.aktivitas_menu_pmb where jenis=p_baca on conflict do nothing;
 end if;
 select jsonb_build_object('pendaftar',count(*) filter(where a.jenis='pendaftar'),'pembayaran',count(*) filter(where a.jenis='pembayaran'))
 into hasil from pmb_private.aktivitas_menu_pmb a
 where a.pelaku_id is distinct from auth.uid() and not exists(select 1 from pmb_private.aktivitas_menu_dibaca d where d.pengguna_id=auth.uid() and d.aktivitas_id=a.id);
 return hasil;
end $$;
revoke all on function public.badge_menu_petugas_pmb(text) from public,anon;
grant execute on function public.badge_menu_petugas_pmb(text) to authenticated;

create function pmb_private.catat_aktivitas_pendaftar() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into pmb_private.aktivitas_menu_pmb(jenis,pendaftaran_id,pelaku_id) values('pendaftar',new.id,auth.uid());
 return new;
end $$;
revoke all on function pmb_private.catat_aktivitas_pendaftar() from public,anon,authenticated;
create trigger catat_aktivitas_pendaftar after insert on public.pendaftaran for each row execute function pmb_private.catat_aktivitas_pendaftar();

create function pmb_private.metadata_pelunasan_tagihan() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.status='lunas' then
  if tg_op='INSERT' or old.status is distinct from new.status then
   new.divalidasi_pada:=coalesce(new.divalidasi_pada,now());
   if new.nominal>0 and new.kredit_pengalihan>=new.nominal then new.metode_pelunasan:='pengalihan'; end if;
  end if;
 else new.divalidasi_pada:=null;new.metode_pelunasan:=null;
 end if;
 return new;
end $$;
revoke all on function pmb_private.metadata_pelunasan_tagihan() from public,anon,authenticated;
create trigger metadata_pelunasan_tagihan before insert or update of status on public.tagihan for each row execute function pmb_private.metadata_pelunasan_tagihan();

create function pmb_private.catat_aktivitas_pembayaran() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.status='lunas' and (tg_op='INSERT' or old.status is distinct from new.status)
  and new.aktif and new.nominal>new.kredit_pengalihan and new.pembayar='calon' then
  insert into pmb_private.aktivitas_menu_pmb(jenis,pendaftaran_id,tagihan_id,pelaku_id) values('pembayaran',new.pendaftaran_id,new.id,auth.uid());
 end if;
 return new;
end $$;
revoke all on function pmb_private.catat_aktivitas_pembayaran() from public,anon,authenticated;
create trigger catat_aktivitas_pembayaran after insert or update of status on public.tagihan for each row execute function pmb_private.catat_aktivitas_pembayaran();

create function pmb_private.catat_metode_manual() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.tindakan='verifikasi_manual' and new.status_sesudah='lunas' then
  update public.tagihan set metode_pelunasan='manual',divalidasi_pada=new.dicatat_pada where id=new.tagihan_id and status='lunas';
 end if;
 return new;
end $$;
revoke all on function pmb_private.catat_metode_manual() from public,anon,authenticated;
create trigger catat_metode_manual after insert on public.riwayat_verifikasi_pembayaran_pmb for each row execute function pmb_private.catat_metode_manual();
