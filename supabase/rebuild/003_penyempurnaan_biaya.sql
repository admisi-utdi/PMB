-- Pembaruan setelah 001 dan 002. Mempertahankan tarif serta pendaftaran yang ada.
begin;
alter table public.pengaturan_prodi add column potongan_jenis text not null default 'tidak_ada' check(potongan_jenis in ('tidak_ada','persen','nominal'));
alter table public.pengaturan_prodi add column potongan_nilai numeric(16,2) not null default 0 check(potongan_nilai>=0);
alter table public.pengaturan_prodi add column potongan_keterangan text not null default '';
alter table public.konfigurasi_pmb add column kelompok_periode_id uuid not null default gen_random_uuid();
alter table public.pendaftaran add column kelompok_periode_id uuid;
update public.pendaftaran p set kelompok_periode_id=k.kelompok_periode_id from public.konfigurasi_pmb k where k.id=p.konfigurasi_id;
alter table public.pendaftaran alter column kelompok_periode_id set not null;
create unique index satu_pendaftaran_per_periode on public.pendaftaran(pengguna_id,kelompok_periode_id);
create function public.isi_kelompok_periode() returns trigger language plpgsql security definer set search_path='' as $$
begin select kelompok_periode_id into new.kelompok_periode_id from public.konfigurasi_pmb where id=new.konfigurasi_id; return new; end $$;
create trigger kelompok_periode_pendaftaran before insert on public.pendaftaran for each row execute function public.isi_kelompok_periode();
create or replace function public.hitung_biaya_pmb(p_konfigurasi uuid,p_prodi text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.pengaturan_prodi%rowtype;j text;baris jsonb:='[]';jadwal jsonb:='[]';a record;n bigint;terbagi bigint:=0;potongan bigint:=0;bersih bigint;awal bigint:=0;total bigint:=0;
begin
 select * into r from public.pengaturan_prodi where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 if not found or not exists(select 1 from public.konfigurasi_pmb where id=p_konfigurasi and (status='terbit' or public.admin_pmb())) then return null; end if;
 select jenjang into j from public.program_studi where kode=p_prodi;
 if j='S1' then
  potongan:=case r.potongan_jenis when 'persen' then round(r.ipi*r.potongan_nilai/100)::bigint when 'nominal' then r.potongan_nilai::bigint else 0 end;
  bersih:=r.ipi-potongan;
  for a in select value,ordinality from jsonb_array_elements(r.angsuran_ipi) with ordinality loop
   n:=case when a.ordinality=jsonb_array_length(r.angsuran_ipi) then bersih-terbagi else round(bersih*(a.value->>'persen')::numeric/100)::bigint end;
   terbagi:=terbagi+n;
   jadwal:=jadwal||jsonb_build_array(jsonb_build_object('urut',a.ordinality,'persen',(a.value->>'persen')::numeric,'semester',(a.value->>'semester')::int,'nominal',n,'pertama',('ipi_'||a.ordinality)=any(r.tagihan_pertama)));
   if (a.value->>'semester')::int=1 then
    baris:=baris||jsonb_build_array(jsonb_build_object('kode','ipi_'||a.ordinality,'nama','IPI angsuran '||a.ordinality||' ('||(a.value->>'persen')||'%)','nominal',n,'pertama',('ipi_'||a.ordinality)=any(r.tagihan_pertama)));
   end if;
  end loop;
  baris:=baris||jsonb_build_array(jsonb_build_object('kode','spp_tetap','nama','SPP tetap','nominal',r.spp_tetap,'pertama','spp_tetap'=any(r.tagihan_pertama)),jsonb_build_object('kode','spp_variabel','nama','SPP variabel: '||r.sks_semester_1||' SKS × Rp'||r.tarif_sks,'nominal',r.tarif_sks*r.sks_semester_1,'pertama','spp_variabel'=any(r.tagihan_pertama)));
 else
  for i in 1..r.bulan_semester_1 loop
   baris:=baris||jsonb_build_array(jsonb_build_object('kode','bulan_'||i,'nama','SPP bulan '||i,'nominal',r.spp_bulanan,'pertama',i=1));
  end loop;
 end if;
 select sum((value->>'nominal')::bigint),coalesce(sum((value->>'nominal')::bigint) filter(where (value->>'pertama')::boolean),0) into total,awal from jsonb_array_elements(baris);
 return jsonb_build_object('biaya_daftar',r.biaya_daftar,'tagihan_pertama',awal,'semester_1',total,'rincian',baris,'jadwal_ipi',jadwal,'ipi_awal',r.ipi,'potongan_ipi',potongan,'ipi_bersih',coalesce(bersih,0),'potongan_keterangan',r.potongan_keterangan,'proyeksi_studi',case when j='S2' then r.spp_bulanan*r.lama_bulan else null end);
end $$;


create or replace function public.buat_rancangan_pmb(p_nama text) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;s uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 if length(trim(p_nama))<3 then raise exception 'Isi nama periode'; end if;
 insert into public.konfigurasi_pmb(nama) values(trim(p_nama)) returning id into v;
 select id into s from public.konfigurasi_pmb where status='terbit' order by terbit_pada desc limit 1;
 if s is null then
 insert into public.pengaturan_prodi(konfigurasi_id,kode_prodi,ipi,spp_tetap,tarif_sks,sks_semester_1,spp_bulanan,tagihan_pertama,angsuran_ipi)
 select v,kode,case when jenjang='S2' then 0 when kode='MR' then 10000000 else 15000000 end,case when jenjang='S1' then 2000000 else 0 end,case when jenjang='S1' then 200000 else 0 end,case when jenjang='S1' then 18 else 0 end,case when jenjang='S2' then 2000000 else 0 end,case when jenjang='S2' then array['bulan_1'] else array['ipi_1','spp_tetap'] end,case when jenjang='S2' then '[]'::jsonb else '[{"persen":25,"semester":1},{"persen":25,"semester":1},{"persen":25,"semester":2},{"persen":25,"semester":2}]'::jsonb end from public.program_studi;
 else
 insert into public.pengaturan_prodi select v,kode_prodi,dibuka,seleksi,cara_kuliah,biaya_daftar,ipi,spp_tetap,tarif_sks,sks_semester_1,spp_bulanan,bulan_semester_1,lama_bulan,angsuran_ipi,tagihan_pertama,syarat,potongan_jenis,potongan_nilai,potongan_keterangan from public.pengaturan_prodi where konfigurasi_id=s;
 update public.konfigurasi_pmb k set mulai=o.mulai,selesai=o.selesai,judul=o.judul,deskripsi=o.deskripsi,syarat=o.syarat,beasiswa=o.beasiswa,setelah_daftar=o.setelah_daftar from public.konfigurasi_pmb o where k.id=v and o.id=s;
 end if;
 return v;
end $$;


alter function public.simpan_rancangan_pmb(uuid,jsonb,jsonb) rename to simpan_rancangan_pmb_dasar;
revoke all on function public.simpan_rancangan_pmb_dasar(uuid,jsonb,jsonb) from public,anon,authenticated;
create function public.simpan_rancangan_pmb(p_id uuid,p_konfigurasi jsonb,p_prodi jsonb) returns void language plpgsql security definer set search_path='' as $$
declare r jsonb;jenis text;nilai numeric;
begin
 perform public.simpan_rancangan_pmb_dasar(p_id,p_konfigurasi,p_prodi);
 for r in select value from jsonb_array_elements(p_prodi) loop
  jenis:=coalesce(r->>'potongan_jenis','tidak_ada');nilai:=coalesce((r->>'potongan_nilai')::numeric,0);
  if jenis not in ('tidak_ada','persen','nominal') or nilai<0 or round(nilai,2)<>nilai or (jenis='persen' and nilai>100) or (jenis='nominal' and (nilai>(r->>'ipi')::bigint or trunc(nilai)<>nilai)) then raise exception 'Potongan IPI tidak valid atau melebihi IPI'; end if;
  if jenis<>'tidak_ada' and nilai>0 and length(trim(coalesce(r->>'potongan_keterangan','')))<3 then raise exception 'Isi keterangan potongan IPI'; end if;
  if r->>'kode_prodi'='MTI' and jenis<>'tidak_ada' then raise exception 'S2 tidak memiliki IPI'; end if;
  update public.pengaturan_prodi set potongan_jenis=jenis,potongan_nilai=case when jenis='tidak_ada' then 0 else nilai end,potongan_keterangan=coalesce(r->>'potongan_keterangan','') where konfigurasi_id=p_id and kode_prodi=r->>'kode_prodi';
 end loop;
end $$;
revoke all on function public.simpan_rancangan_pmb(uuid,jsonb,jsonb) from public,anon;
grant execute on function public.simpan_rancangan_pmb(uuid,jsonb,jsonb) to authenticated;

create function public.revisi_konfigurasi_pmb(p_id uuid) returns uuid language plpgsql security definer set search_path='' as $$
declare k public.konfigurasi_pmb%rowtype;v uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 perform pg_advisory_xact_lock(2027001);
 select * into k from public.konfigurasi_pmb where id=p_id and status='terbit' for share;
 if not found then raise exception 'Pilih versi yang sedang terbit'; end if;
 v:=public.buat_rancangan_pmb(k.nama||' · revisi');
 update public.konfigurasi_pmb set kelompok_periode_id=k.kelompok_periode_id where id=v;
 return v;
end $$;
revoke all on function public.revisi_konfigurasi_pmb(uuid) from public,anon;
grant execute on function public.revisi_konfigurasi_pmb(uuid) to authenticated;

create table public.skema_biaya_khusus(
 id uuid primary key default gen_random_uuid(),nama text not null check(length(trim(nama))>=3),
 per_bulan bigint not null check(per_bulan>0),bulan_semester_1 integer not null check(bulan_semester_1 between 1 and 12),
 lama_bulan integer not null check(lama_bulan between 1 and 120 and lama_bulan>=bulan_semester_1),
 keterangan text not null,aktif boolean not null default true,dibuat_pada timestamptz not null default now()
);
create table public.riwayat_perubahan_biaya(
 id uuid primary key default gen_random_uuid(),pendaftaran_id uuid not null references public.pendaftaran(id),
 skema_id uuid not null references public.skema_biaya_khusus(id),sebelum jsonb not null,sesudah jsonb not null,
 alasan text not null,admin_id uuid not null references public.pengguna(id),waktu timestamptz not null default now()
);
alter table public.skema_biaya_khusus enable row level security;
alter table public.riwayat_perubahan_biaya enable row level security;
create policy baca_skema_khusus on public.skema_biaya_khusus for select to authenticated using(public.admin_pmb());
create policy baca_perubahan_biaya on public.riwayat_perubahan_biaya for select to authenticated using(public.petugas_pmb());
revoke all on public.skema_biaya_khusus,public.riwayat_perubahan_biaya from anon,authenticated;
grant select on public.skema_biaya_khusus,public.riwayat_perubahan_biaya to authenticated;
create function public.simpan_skema_khusus(p_id uuid,p_nama text,p_bulanan bigint,p_bulan_semester integer,p_lama integer,p_keterangan text,p_aktif boolean) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 if p_id is null then
  insert into public.skema_biaya_khusus(nama,per_bulan,bulan_semester_1,lama_bulan,keterangan,aktif) values(trim(p_nama),p_bulanan,p_bulan_semester,p_lama,coalesce(p_keterangan,''),p_aktif) returning id into v;
 else
  update public.skema_biaya_khusus set nama=trim(p_nama),per_bulan=p_bulanan,bulan_semester_1=p_bulan_semester,lama_bulan=p_lama,keterangan=coalesce(p_keterangan,''),aktif=p_aktif where id=p_id returning id into v;
  if not found then raise exception 'Skema tidak ditemukan'; end if;
 end if;
 return v;
end $$;
create function public.pratinjau_skema_khusus(p_pendaftaran uuid,p_skema uuid) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare s public.skema_biaya_khusus%rowtype;p public.pendaftaran%rowtype;baris jsonb:='[]';
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran;
 if not found then raise exception 'Pendaftaran tidak ditemukan'; end if;
 select * into s from public.skema_biaya_khusus where id=p_skema and aktif;
 if not found then raise exception 'Skema tidak aktif'; end if;
 for i in 1..s.bulan_semester_1 loop
  baris:=baris||jsonb_build_array(jsonb_build_object('kode','bulan_'||i,'nama','Biaya kuliah bulan '||i,'nominal',s.per_bulan,'pertama',i=1));
 end loop;
 return jsonb_build_object('biaya_daftar',p.rincian_biaya->'biaya_daftar','tagihan_pertama',s.per_bulan,'semester_1',s.per_bulan*s.bulan_semester_1,'rincian',baris,'jadwal_ipi','[]'::jsonb,'proyeksi_studi',s.per_bulan*s.lama_bulan,'skema_khusus',s.nama,'keterangan_skema',s.keterangan,'bulanan',s.per_bulan,'lama_bulan',s.lama_bulan);
end $$;
create function public.tetapkan_skema_khusus(p_pendaftaran uuid,p_skema uuid,p_alasan text,p_pratinjau jsonb) returns void language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype;harga jsonb;t public.tagihan%rowtype;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 if length(trim(coalesce(p_alasan,'')))<5 then raise exception 'Isi alasan penetapan skema'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if not found or p.status='ditolak' then raise exception 'Pendaftaran tidak dapat diubah'; end if;
 perform 1 from public.skema_biaya_khusus where id=p_skema for share;
 select * into t from public.tagihan where pendaftaran_id=p.id and jenis='kuliah_pertama' for update;
 if found and t.status<>'belum_bayar' then raise exception 'Tagihan sedang diproses atau sudah dibayar; perlu rekonsiliasi sebelum perubahan'; end if;
 harga:=public.pratinjau_skema_khusus(p.id,p_skema);
 if harga is distinct from p_pratinjau then raise exception 'Skema berubah. Periksa pratinjau terbaru'; end if;
 insert into public.riwayat_perubahan_biaya(pendaftaran_id,skema_id,sebelum,sesudah,alasan,admin_id) values(p.id,p_skema,p.rincian_biaya,harga,trim(p_alasan),auth.uid());
 update public.pendaftaran set rincian_biaya=harga where id=p.id;
 update public.tagihan set nominal=(harga->>'tagihan_pertama')::bigint where pendaftaran_id=p.id and jenis='kuliah_pertama';
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'Penetapan skema biaya khusus: '||trim(p_alasan),auth.uid());
end $$;
revoke all on function public.simpan_skema_khusus(uuid,text,bigint,integer,integer,text,boolean),public.pratinjau_skema_khusus(uuid,uuid),public.tetapkan_skema_khusus(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.simpan_skema_khusus(uuid,text,bigint,integer,integer,text,boolean),public.pratinjau_skema_khusus(uuid,uuid),public.tetapkan_skema_khusus(uuid,uuid,text,jsonb) to authenticated;
commit;
