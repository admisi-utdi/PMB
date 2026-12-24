begin;
create table public.skema_potongan_ipi(
 id uuid primary key default gen_random_uuid(), nama text not null check(length(trim(nama))>=3),
 jenis text not null check(jenis in ('persen','nominal')), nilai numeric(16,2) not null check(nilai>0),
 keterangan text not null default '', aktif boolean not null default true, dibuat_pada timestamptz not null default now(),
 check((jenis='persen' and nilai<=100) or (jenis='nominal' and trunc(nilai)=nilai))
);
create table public.riwayat_potongan_ipi(
 id uuid primary key default gen_random_uuid(), pendaftaran_id uuid not null references public.pendaftaran(id),
 skema_id uuid references public.skema_potongan_ipi(id), sebelum jsonb not null, sesudah jsonb not null,
 alasan text not null, admin_id uuid not null references public.pengguna(id), waktu timestamptz not null default now()
);
alter table public.skema_potongan_ipi enable row level security;
alter table public.riwayat_potongan_ipi enable row level security;
create policy baca_skema_potongan on public.skema_potongan_ipi for select to authenticated using(public.admin_pmb());
create policy baca_riwayat_potongan on public.riwayat_potongan_ipi for select to authenticated using(public.admin_pmb());
revoke all on public.skema_potongan_ipi, public.riwayat_potongan_ipi from public,anon,authenticated;
grant select on public.skema_potongan_ipi,public.riwayat_potongan_ipi to authenticated;

create function public.simpan_skema_potongan_ipi(p_id uuid,p_nama text,p_jenis text,p_nilai numeric,p_keterangan text,p_aktif boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 if p_id is null then
  insert into public.skema_potongan_ipi(nama,jenis,nilai,keterangan,aktif) values(trim(p_nama),p_jenis,p_nilai,coalesce(p_keterangan,''),p_aktif) returning id into v;
 else
  update public.skema_potongan_ipi set nama=trim(p_nama),jenis=p_jenis,nilai=p_nilai,keterangan=coalesce(p_keterangan,''),aktif=p_aktif where id=p_id returning id into v;
  if not found then raise exception 'Skema potongan tidak ditemukan'; end if;
 end if;
 return v;
end $$;

create function public.pratinjau_potongan_ipi(p_pendaftaran uuid,p_skema uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare p public.pendaftaran%rowtype;s public.skema_potongan_ipi%rowtype;h jsonb;ipi bigint;umum bigint;khusus bigint;bersih bigint;baris jsonb:='[]';jadwal jsonb:='[]';item jsonb;nominal bigint;terbagi bigint:=0;total bigint:=0;awal bigint:=0;urut int;jumlah int;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran;
 if not found or p.status='ditolak' then raise exception 'Pendaftaran tidak tersedia'; end if;
 h:=p.rincian_biaya;
 if h ? 'skema_khusus' or coalesce(jsonb_array_length(h->'jadwal_ipi'),0)=0 then raise exception 'Pendaftaran ini tidak memakai angsuran IPI'; end if;
 if p_skema is not null then
  select * into s from public.skema_potongan_ipi where id=p_skema and aktif;
  if not found then raise exception 'Skema potongan tidak aktif'; end if;
 end if;
 ipi:=(h->>'ipi_awal')::bigint;
 umum:=coalesce((h->>'potongan_umum_asli')::bigint,(h->>'potongan_umum')::bigint,(h->>'potongan_ipi')::bigint,0);
 khusus:=case when p_skema is null then 0 when s.jenis='persen' then round(ipi*s.nilai/100)::bigint else s.nilai::bigint end;
 if khusus>ipi then raise exception 'Potongan khusus melebihi IPI'; end if;
 bersih:=ipi-case when p_skema is null then umum else khusus end;jumlah:=jsonb_array_length(h->'jadwal_ipi');
 for item in select value from jsonb_array_elements(h->'jadwal_ipi') loop
  urut:=(item->>'urut')::int;
  nominal:=case when urut=jumlah then bersih-terbagi else round(bersih*(item->>'persen')::numeric/100)::bigint end;
  terbagi:=terbagi+nominal;
  jadwal:=jadwal||jsonb_build_array(item||jsonb_build_object('nominal',nominal));
 end loop;
 for item in select value from jsonb_array_elements(h->'rincian') loop
  if left(item->>'kode',4)='ipi_' then
   select (value->>'nominal')::bigint into nominal from jsonb_array_elements(jadwal) where value->>'urut'=substring(item->>'kode' from 5);
   item:=item||jsonb_build_object('nominal',nominal);
  else nominal:=(item->>'nominal')::bigint; end if;
  total:=total+nominal;
  if (item->>'pertama')::boolean then awal:=awal+nominal; end if;
  baris:=baris||jsonb_build_array(item);
 end loop;
 return (h-'nama_potongan_khusus'-'potongan_keterangan_khusus')||jsonb_build_object('potongan_umum_asli',umum,'potongan_umum',case when p_skema is null then umum else 0 end,'potongan_khusus',khusus,'potongan_ipi',ipi-bersih,'ipi_bersih',bersih,'jadwal_ipi',jadwal,'rincian',baris,'tagihan_pertama',awal,'semester_1',total,'jenis_potongan_terpilih',case when p_skema is null then 'umum' else 'khusus' end)||case when p_skema is null then '{}'::jsonb else jsonb_build_object('nama_potongan_khusus',s.nama,'potongan_keterangan_khusus',s.keterangan) end;
end $$;

create function public.tetapkan_potongan_ipi(p_pendaftaran uuid,p_skema uuid,p_alasan text,p_pratinjau jsonb) returns void language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype;baru jsonb;t public.tagihan%rowtype;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 if length(trim(coalesce(p_alasan,'')))<5 then raise exception 'Isi alasan penetapan potongan'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if not found then raise exception 'Pendaftaran tidak ditemukan'; end if;
 select * into t from public.tagihan where pendaftaran_id=p.id and jenis='kuliah_pertama' for update;
 if found and t.status<>'belum_bayar' then raise exception 'Tagihan sedang diproses atau sudah dibayar; perlu rekonsiliasi'; end if;
 baru:=public.pratinjau_potongan_ipi(p_pendaftaran,p_skema);
 if baru is distinct from p_pratinjau then raise exception 'Pratinjau berubah. Muat ulang'; end if;
 insert into public.riwayat_potongan_ipi(pendaftaran_id,skema_id,sebelum,sesudah,alasan,admin_id) values(p.id,p_skema,p.rincian_biaya,baru,trim(p_alasan),auth.uid());
 update public.pendaftaran set rincian_biaya=baru where id=p.id;
 update public.tagihan set nominal=(baru->>'tagihan_pertama')::bigint where pendaftaran_id=p.id and jenis='kuliah_pertama';
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'Potongan IPI khusus: '||trim(p_alasan),auth.uid());
end $$;
revoke all on function public.simpan_skema_potongan_ipi(uuid,text,text,numeric,text,boolean),public.pratinjau_potongan_ipi(uuid,uuid),public.tetapkan_potongan_ipi(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.simpan_skema_potongan_ipi(uuid,text,text,numeric,text,boolean),public.pratinjau_potongan_ipi(uuid,uuid),public.tetapkan_potongan_ipi(uuid,uuid,text,jsonb) to authenticated;
commit;
