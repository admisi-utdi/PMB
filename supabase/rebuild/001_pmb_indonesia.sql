begin;
create table public.pengguna (
 id uuid primary key references auth.users(id) on delete cascade,
 nama text not null default '', peran text not null default 'calon' check(peran in ('admin','operator','calon'))
);
insert into public.pengguna select id,coalesce(raw_user_meta_data->>'full_name',''),'calon' from auth.users;
update public.pengguna u set peran=case p.role when 'admin' then 'admin' when 'admission' then 'operator' else 'calon' end
from public.profiles p where p.user_id=u.id;
create function public.buat_pengguna_pmb() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.pengguna(id,nama) values(new.id,coalesce(new.raw_user_meta_data->>'full_name','')); return new; end $$;
create trigger pengguna_pmb_baru after insert on auth.users for each row execute function public.buat_pengguna_pmb();
create function public.admin_pmb() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.pengguna where id=auth.uid() and peran='admin') $$;
create function public.petugas_pmb() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.pengguna where id=auth.uid() and peran in ('admin','operator')) $$;
create table public.program_studi(kode text primary key,nama text not null,jenjang text not null check(jenjang in ('S1','S2')));
insert into public.program_studi values ('BD','Bisnis Digital','S1'),('IF','Informatika','S1'),('MR','Manajemen Ritel','S1'),('SI','Sistem Informasi','S1'),('TK','Teknik Komputer','S1'),('MTI','Teknologi Informasi','S2');
create table public.konfigurasi_pmb(
 id uuid primary key default gen_random_uuid(),nama text not null,status text not null default 'rancangan' check(status in ('rancangan','terbit','arsip')),
 mulai date,selesai date,judul text not null default 'Pahami pilihanmu. Simulasikan dulu.',
 deskripsi text not null default 'Lihat pilihan studi, syarat, dan rincian biaya sebelum mendaftar.',
 syarat text not null default '',beasiswa text not null default 'Informasi beasiswa akan diumumkan oleh admisi.',
 setelah_daftar text not null default 'Bayar biaya pendaftaran, lalu pantau hasil pemeriksaan melalui akunmu.',
 dibuat_pada timestamptz not null default now(),terbit_pada timestamptz, check(mulai is null or selesai is null or mulai<=selesai)
);
create unique index satu_periode_terbit on public.konfigurasi_pmb(status) where status='terbit';
create table public.pengaturan_prodi(
 konfigurasi_id uuid references public.konfigurasi_pmb(id) on delete cascade,kode_prodi text references public.program_studi(kode),
 dibuka boolean not null default true,
 seleksi text[] not null default array['rapor','utbk','prestasi','tes','tka'],
 cara_kuliah text[] not null default array['tatap_muka'],
 biaya_daftar bigint check(biaya_daftar>=0),ipi bigint not null default 0 check(ipi>=0),spp_tetap bigint not null default 0 check(spp_tetap>=0),
 tarif_sks bigint not null default 0 check(tarif_sks>=0),sks_semester_1 integer not null default 18 check(sks_semester_1 between 0 and 30),
 spp_bulanan bigint not null default 0 check(spp_bulanan>=0),bulan_semester_1 integer not null default 6 check(bulan_semester_1 between 1 and 12),lama_bulan integer not null default 18 check(lama_bulan between 1 and 120),
 angsuran_ipi jsonb not null default '[{"persen":25,"semester":1},{"persen":25,"semester":1},{"persen":25,"semester":2},{"persen":25,"semester":2}]',
 tagihan_pertama text[] not null default array['ipi_1','spp_tetap'],syarat text not null default '',
 primary key(konfigurasi_id,kode_prodi)
);
create table public.pendaftaran(
 id uuid primary key default gen_random_uuid(),pengguna_id uuid not null references public.pengguna(id),konfigurasi_id uuid not null references public.konfigurasi_pmb(id),kode_prodi text not null references public.program_studi(kode),
 nomor text not null unique,nama text not null,telepon text not null,asal_sekolah text not null,dasar_seleksi text not null,cara_kuliah text not null,
 status text not null default 'dikirim' check(status in ('dikirim','diperiksa','diterima','ditolak')),
 rincian_biaya jsonb not null,dikirim_pada timestamptz not null default now(),diterima_pada timestamptz,
 unique(pengguna_id,konfigurasi_id)
);
create table public.tagihan(id uuid primary key default gen_random_uuid(),pendaftaran_id uuid not null references public.pendaftaran(id),jenis text not null check(jenis in ('pendaftaran','kuliah_pertama')),nominal bigint not null check(nominal>=0),jatuh_tempo timestamptz not null,status text not null default 'belum_bayar' check(status in ('belum_bayar','menunggu','lunas','kedaluwarsa')),unique(pendaftaran_id,jenis));
create table public.riwayat_pendaftaran(id uuid primary key default gen_random_uuid(),pendaftaran_id uuid not null references public.pendaftaran(id),status text not null,catatan text not null default '',petugas_id uuid references public.pengguna(id),waktu timestamptz not null default now());

alter table public.pengguna enable row level security;
alter table public.program_studi enable row level security;
alter table public.konfigurasi_pmb enable row level security;
alter table public.pengaturan_prodi enable row level security;
alter table public.pendaftaran enable row level security;
alter table public.tagihan enable row level security;
alter table public.riwayat_pendaftaran enable row level security;
create policy baca_pengguna on public.pengguna for select to authenticated using(id=auth.uid() or public.petugas_pmb());
create policy baca_prodi on public.program_studi for select to anon,authenticated using(true);
create policy baca_konfigurasi on public.konfigurasi_pmb for select to anon,authenticated using(status='terbit' or public.admin_pmb());
create policy baca_pengaturan on public.pengaturan_prodi for select to anon,authenticated using(public.admin_pmb() or exists(select 1 from public.konfigurasi_pmb k where k.id=konfigurasi_id and k.status='terbit'));
create policy baca_pendaftaran on public.pendaftaran for select to authenticated using(pengguna_id=auth.uid() or public.petugas_pmb());
create policy baca_tagihan on public.tagihan for select to authenticated using(exists(select 1 from public.pendaftaran p where p.id=pendaftaran_id and (p.pengguna_id=auth.uid() or public.petugas_pmb())));
create policy baca_riwayat on public.riwayat_pendaftaran for select to authenticated using(exists(select 1 from public.pendaftaran p where p.id=pendaftaran_id and (p.pengguna_id=auth.uid() or public.petugas_pmb())));
grant select on public.program_studi,public.konfigurasi_pmb,public.pengaturan_prodi to anon,authenticated;
grant select on public.pengguna,public.pendaftaran,public.tagihan,public.riwayat_pendaftaran to authenticated;
revoke insert,update,delete on public.pengguna,public.program_studi,public.konfigurasi_pmb,public.pengaturan_prodi,public.pendaftaran,public.tagihan,public.riwayat_pendaftaran from anon,authenticated;

create function public.hitung_biaya_pmb(p_konfigurasi uuid,p_prodi text) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare r public.pengaturan_prodi%rowtype;j text;baris jsonb:='[]';a record;n bigint;awal bigint:=0;total bigint:=0;
begin
 select * into r from public.pengaturan_prodi where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi;
 if not found or not exists(select 1 from public.konfigurasi_pmb where id=p_konfigurasi and (status='terbit' or public.admin_pmb())) then return null; end if;
 select jenjang into j from public.program_studi where kode=p_prodi;
 if j='S1' then
  for a in select value,ordinality from jsonb_array_elements(r.angsuran_ipi) with ordinality loop
   if (a.value->>'semester')::int=1 then
    n:=round(r.ipi*(a.value->>'persen')::numeric/100)::bigint;
    baris:=baris||jsonb_build_array(jsonb_build_object('kode','ipi_'||a.ordinality,'nama','IPI angsuran '||a.ordinality||' ('||(a.value->>'persen')||'%)','nominal',n,'pertama',('ipi_'||a.ordinality)=any(r.tagihan_pertama)));
   end if;
  end loop;
  baris:=baris||jsonb_build_array(jsonb_build_object('kode','spp_tetap','nama','SPP tetap','nominal',r.spp_tetap,'pertama','spp_tetap'=any(r.tagihan_pertama)),jsonb_build_object('kode','spp_variabel','nama','SPP variabel: '||r.sks_semester_1||' SKS','nominal',r.tarif_sks*r.sks_semester_1,'pertama','spp_variabel'=any(r.tagihan_pertama)));
 else
  for i in 1..r.bulan_semester_1 loop
   baris:=baris||jsonb_build_array(jsonb_build_object('kode','bulan_'||i,'nama','SPP bulan '||i,'nominal',r.spp_bulanan,'pertama',i=1));
  end loop;
 end if;
 select sum((value->>'nominal')::bigint),coalesce(sum((value->>'nominal')::bigint) filter(where (value->>'pertama')::boolean),0) into total,awal from jsonb_array_elements(baris);
 return jsonb_build_object('biaya_daftar',r.biaya_daftar,'tagihan_pertama',awal,'semester_1',total,'rincian',baris,'proyeksi_studi',case when j='S2' then r.spp_bulanan*r.lama_bulan else null end);
end $$;

create function public.buat_rancangan_pmb(p_nama text) returns uuid language plpgsql security definer set search_path='' as $$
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
 insert into public.pengaturan_prodi select v,kode_prodi,dibuka,seleksi,cara_kuliah,biaya_daftar,ipi,spp_tetap,tarif_sks,sks_semester_1,spp_bulanan,bulan_semester_1,lama_bulan,angsuran_ipi,tagihan_pertama,syarat from public.pengaturan_prodi where konfigurasi_id=s;
 update public.konfigurasi_pmb k set mulai=o.mulai,selesai=o.selesai,judul=o.judul,deskripsi=o.deskripsi,syarat=o.syarat,beasiswa=o.beasiswa,setelah_daftar=o.setelah_daftar from public.konfigurasi_pmb o where k.id=v and o.id=s;
 end if;
 return v;
end $$;

create function public.simpan_rancangan_pmb(p_id uuid,p_konfigurasi jsonb,p_prodi jsonb) returns void language plpgsql security definer set search_path='' as $$
declare r jsonb;a jsonb;j text;jumlah numeric;sebelum int;sem int;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 perform 1 from public.konfigurasi_pmb where id=p_id and status='rancangan' for update;
 if not found then raise exception 'Buat rancangan untuk mengubah konfigurasi'; end if;
 if jsonb_typeof(p_prodi) is distinct from 'array' or jsonb_array_length(p_prodi)<>6 then raise exception 'Enam prodi harus lengkap'; end if;
 if (select count(distinct value->>'kode_prodi') from jsonb_array_elements(p_prodi))<>6 then raise exception 'Prodi ganda'; end if;
 update public.konfigurasi_pmb set nama=p_konfigurasi->>'nama',mulai=nullif(p_konfigurasi->>'mulai','')::date,selesai=nullif(p_konfigurasi->>'selesai','')::date,judul=p_konfigurasi->>'judul',deskripsi=p_konfigurasi->>'deskripsi',syarat=p_konfigurasi->>'syarat',beasiswa=p_konfigurasi->>'beasiswa',setelah_daftar=p_konfigurasi->>'setelah_daftar' where id=p_id;
 for r in select value from jsonb_array_elements(p_prodi) loop
  select jenjang into j from public.program_studi where kode=r->>'kode_prodi'; if not found then raise exception 'Prodi tidak dikenal'; end if;
  if j='S1' then
   if jsonb_typeof(r->'angsuran_ipi') is distinct from 'array' or jsonb_array_length(r->'angsuran_ipi') not between 1 and 12 then raise exception 'Isi 1–12 angsuran IPI'; end if;
   jumlah:=0;sebelum:=1;
   for a in select value from jsonb_array_elements(r->'angsuran_ipi') loop
    sem:=(a->>'semester')::int;
    if sem is null or a->>'persen' is null or (a->>'semester')::numeric<>sem or sem<sebelum or sem>8 or (a->>'persen')::numeric<=0 or round((a->>'persen')::numeric,2)<>(a->>'persen')::numeric then raise exception 'Persentase atau urutan semester tidak valid'; end if;
    jumlah:=jumlah+(a->>'persen')::numeric;sebelum:=sem;
   end loop;
   if jumlah<>100 or (r->'angsuran_ipi'->0->>'semester')::int<>1 then raise exception 'Total IPI harus 100 persen, mulai semester 1'; end if;
   if jsonb_typeof(r->'tagihan_pertama') is distinct from 'array' or not (r->'tagihan_pertama') <@ '["ipi_1","spp_tetap","spp_variabel"]'::jsonb or jsonb_array_length(r->'tagihan_pertama')=0 then raise exception 'Pilih komponen tagihan pertama'; end if;
  end if;
  if jsonb_typeof(r->'seleksi') is distinct from 'array' or not (r->'seleksi') <@ '["rapor","utbk","tka","prestasi","tes"]'::jsonb or jsonb_typeof(r->'cara_kuliah') is distinct from 'array' or not (r->'cara_kuliah') <@ '["tatap_muka","smart_learning","hybrid"]'::jsonb then raise exception 'Pilihan matriks tidak valid'; end if;
  update public.pengaturan_prodi set dibuka=(r->>'dibuka')::boolean,seleksi=array(select jsonb_array_elements_text(r->'seleksi')),cara_kuliah=array(select jsonb_array_elements_text(r->'cara_kuliah')),biaya_daftar=nullif(r->>'biaya_daftar','')::bigint,ipi=(r->>'ipi')::bigint,spp_tetap=(r->>'spp_tetap')::bigint,tarif_sks=(r->>'tarif_sks')::bigint,sks_semester_1=(r->>'sks_semester_1')::int,spp_bulanan=(r->>'spp_bulanan')::bigint,bulan_semester_1=(r->>'bulan_semester_1')::int,lama_bulan=(r->>'lama_bulan')::int,angsuran_ipi=r->'angsuran_ipi',tagihan_pertama=case when j='S2' then array['bulan_1'] else array(select jsonb_array_elements_text(r->'tagihan_pertama')) end,syarat=coalesce(r->>'syarat','') where konfigurasi_id=p_id and kode_prodi=r->>'kode_prodi';
 end loop;
end $$;
create function public.terbitkan_pmb(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 perform pg_advisory_xact_lock(2027001);
 perform 1 from public.konfigurasi_pmb where id=p_id and status='rancangan' and mulai is not null and selesai is not null for update;
 if not found then raise exception 'Lengkapi periode rancangan'; end if;
 if not exists(select 1 from public.pengaturan_prodi where konfigurasi_id=p_id and dibuka) then raise exception 'Buka sedikitnya satu prodi'; end if;
 if exists(select 1 from public.pengaturan_prodi where konfigurasi_id=p_id and dibuka and (biaya_daftar is null or cardinality(seleksi)=0 or cardinality(cara_kuliah)=0)) then raise exception 'Lengkapi biaya daftar dan pilihan prodi yang dibuka'; end if;
 update public.konfigurasi_pmb set status='arsip' where status='terbit';
 update public.konfigurasi_pmb set status='terbit',terbit_pada=now() where id=p_id;
end $$;
create function public.kirim_pendaftaran(p_konfigurasi uuid,p_prodi text,p_seleksi text,p_kuliah text,p_nama text,p_telepon text,p_sekolah text,p_harga jsonb) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;q jsonb;
begin
 if auth.uid() is null then raise exception 'Masuk terlebih dahulu'; end if;
 if length(trim(p_nama))<3 or length(trim(p_telepon))<8 or length(trim(p_sekolah))<2 then raise exception 'Lengkapi biodata'; end if;
 perform 1 from public.konfigurasi_pmb where id=p_konfigurasi and status='terbit' and (now() at time zone 'Asia/Jakarta')::date between mulai and selesai for share;
 if not found then raise exception 'Periode pendaftaran tidak aktif'; end if;
 perform 1 from public.pengaturan_prodi where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi and dibuka and p_seleksi=any(seleksi) and p_kuliah=any(cara_kuliah);
 if not found then raise exception 'Pilihan tidak tersedia'; end if;
 q:=public.hitung_biaya_pmb(p_konfigurasi,p_prodi);
 if q is distinct from p_harga then raise exception 'Biaya berubah. Muat ulang simulasi'; end if;
 v:=gen_random_uuid();
 insert into public.pendaftaran(id,pengguna_id,konfigurasi_id,kode_prodi,nomor,nama,telepon,asal_sekolah,dasar_seleksi,cara_kuliah,rincian_biaya)
 values(v,auth.uid(),p_konfigurasi,p_prodi,'UTDI-'||upper(substr(replace(v::text,'-',''),1,12)),trim(p_nama),trim(p_telepon),trim(p_sekolah),p_seleksi,p_kuliah,q);
 insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo) values(v,'pendaftaran',(q->>'biaya_daftar')::bigint,now()+interval '7 days');
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,petugas_id) values(v,'dikirim',auth.uid());
 return v;
end $$;
create function public.proses_pendaftaran(p_id uuid,p_status text,p_catatan text) returns void language plpgsql security definer set search_path='' as $$
declare r public.pendaftaran%rowtype;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 select * into r from public.pendaftaran where id=p_id for update;
 if not found or r.status in ('diterima','ditolak') or p_status not in ('diperiksa','diterima','ditolak') then raise exception 'Perubahan status tidak valid'; end if;
 update public.pendaftaran set status=p_status,diterima_pada=case when p_status='diterima' then now() end where id=p_id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p_id,p_status,coalesce(p_catatan,''),auth.uid());
 if p_status='diterima' then insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo) values(p_id,'kuliah_pertama',(r.rincian_biaya->>'tagihan_pertama')::bigint,now()+interval '30 days'); end if;
end $$;
revoke all on function public.buat_rancangan_pmb(text),public.simpan_rancangan_pmb(uuid,jsonb,jsonb),public.terbitkan_pmb(uuid),public.kirim_pendaftaran(uuid,text,text,text,text,text,text,jsonb),public.proses_pendaftaran(uuid,text,text) from public,anon;
grant execute on function public.buat_rancangan_pmb(text),public.simpan_rancangan_pmb(uuid,jsonb,jsonb),public.terbitkan_pmb(uuid),public.kirim_pendaftaran(uuid,text,text,text,text,text,text,jsonb),public.proses_pendaftaran(uuid,text,text) to authenticated;
grant execute on function public.hitung_biaya_pmb(uuid,text) to anon,authenticated;
commit;
