-- A decision and its supporting memo are committed together. The candidate sees only the tariff.
create table pmb_private.memo_tarif_individual (
 pendaftaran_id uuid primary key references public.pendaftaran(id) on delete cascade,
 dokumen bytea not null check(octet_length(dokumen) between 8 and 2097152),
 harga_sebelum jsonb not null,
 admin_id uuid not null references public.pengguna(id),
 dibuat_pada timestamptz not null default now()
);
alter table pmb_private.memo_tarif_individual enable row level security;
revoke all on pmb_private.memo_tarif_individual from public,anon,authenticated;

-- Monthly installments use differences of cumulative integer amounts so six months sum exactly to one semester.
create function pmb_private.rincian_individual(plan jsonb, periode integer, jumlah integer)
returns jsonb language sql immutable set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('kode','individual_'||n,'nama',item->>'nama','nominal',nilai,'pertama',periode=1) order by n),'[]'::jsonb)
 from jsonb_array_elements(plan->'komponen') with ordinality as komponen(item,n)
 cross join lateral (select (item->>'nominal')::bigint nominal) a
 cross join lateral (select case
   when item->>'basis'='sekali' then case when periode=1 then nominal else 0 end
   when plan->>'cara'='bulanan' then nominal*(periode+jumlah-1)/6-nominal*(periode-1)/6
   else nominal end nilai) b
 where nilai>0
$$;

create function pmb_private.total_individual(rincian jsonb) returns bigint language sql immutable set search_path='' as $$
 select coalesce(sum((item->>'nominal')::bigint),0)::bigint from jsonb_array_elements(rincian) item
$$;

create function pmb_private.tagihan_pertama_individual(p public.pendaftaran) returns void
language plpgsql set search_path='' as $$
declare t public.tagihan%rowtype; harga jsonb:=p.rincian_biaya; batas timestamptz; total bigint;
begin
 if p.status<>'diterima' or not (harga ? 'individual') then raise exception 'Skema belum dapat ditagihkan'; end if;
 select * into t from public.tagihan where pendaftaran_id=p.id and jenis='kuliah_pertama' and urutan=1 for update;
 total:=(harga->>'tagihan_pertama')::bigint;
 if found then
  if t.nominal=total and t.rincian=harga->'rincian' and t.pembayar='calon' then return; end if;
  if t.status<>'belum_bayar' or t.nomor_keuangan is not null or t.dikirim_keuangan_pada is not null then raise exception 'Tagihan registrasi sudah diproses Keuangan'; end if;
  update public.tagihan set nominal=total,rincian=harga->'rincian',pembayar='calon',status=case when total=0 then 'lunas' else 'belum_bayar' end where id=t.id;
 else
  batas:=public.batas_tagihan_pertama_pmb(p.konfigurasi_id,p.diterima_pada,harga->'individual'->>'cara'='bulanan');
  insert into public.tagihan(pendaftaran_id,jenis,nominal,rincian,jatuh_tempo,status)
  values(p.id,'kuliah_pertama',total,harga->'rincian',batas,case when total=0 then 'lunas' else 'belum_bayar' end);
 end if;
end $$;

create function public.tetapkan_tarif_individual(p_id uuid,p_cara text,p_tiga_bulan boolean,p_komponen jsonb,p_memo text)
returns void language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype; dok bytea; item jsonb; plan jsonb; awal jsonb; jumlah integer; harga jsonb; komponen jsonb:='[]';
begin
 if not public.admin_pmb() then raise exception 'Hanya admin yang dapat menetapkan biaya khusus'; end if;
 if p_cara is null or p_cara not in ('bulanan','semesteran','sekaligus') or p_tiga_bulan is null or (p_tiga_bulan and p_cara<>'bulanan') then raise exception 'Skema bayar tidak valid'; end if;
 if jsonb_typeof(p_komponen) is distinct from 'array' or jsonb_array_length(p_komponen) not between 1 and 20 then raise exception 'Isi 1 sampai 20 komponen biaya'; end if;
 for item in select value from jsonb_array_elements(p_komponen) loop
  if nullif(trim(item->>'nama'),'') is null or length(trim(item->>'nama'))>80
   or coalesce(item->>'basis','') not in ('semester','sekali') or (p_cara='sekaligus' and item->>'basis'<>'sekali')
   or coalesce(item->>'nominal','') !~ '^[0-9]{1,10}$' then raise exception 'Periksa nama, dasar biaya, dan nominal setiap komponen'; end if;
  if exists(select 1 from jsonb_array_elements(komponen) x where lower(x->>'nama')=lower(trim(item->>'nama'))) then raise exception 'Nama komponen harus berbeda'; end if;
  komponen:=komponen||jsonb_build_array(jsonb_build_object('nama',trim(item->>'nama'),'basis',item->>'basis','nominal',(item->>'nominal')::bigint));
 end loop;
 if p_memo is null or length(p_memo)>2796204 then raise exception 'Unggah memo PDF maksimal 2 MB'; end if;
 dok:=decode(p_memo,'base64');
 if octet_length(dok) not between 8 and 2097152 or substring(dok from 1 for 5)<>convert_to('%PDF-','UTF8') or position(convert_to('%%EOF','UTF8') in substring(dok from greatest(1,octet_length(dok)-1024)))=0 then raise exception 'Memo harus berupa berkas PDF yang lengkap, maksimal 2 MB'; end if;
 select * into strict p from public.pendaftaran where id=p_id for update;
 if p.mundur_pada is not null or p.status='ditolak' or p.hasil_pembiayaan in ('menunggu','lolos') or coalesce((p.rincian_biaya->>'menunggu_asesmen')::boolean,false) then raise exception 'Periksa status calon, hasil pembiayaan, atau asesmen RPL terlebih dahulu'; end if;
 if p.rincian_biaya ? 'individual' then raise exception 'Ketetapan calon ini sudah tersimpan'; end if;
 perform 1 from public.tagihan where pendaftaran_id=p.id order by id for update;
 if exists(select 1 from public.tagihan where pendaftaran_id=p.id and (jenis in ('ipi','berkala') or (jenis='kuliah_pertama' and (status<>'belum_bayar' or nomor_keuangan is not null or dikirim_keuangan_pada is not null)))) then raise exception 'Tagihan kuliah sudah berjalan. Perlu rekonsiliasi Keuangan sebelum mengganti tarif.'; end if;
 jumlah:=case when p_tiga_bulan then 3 else 1 end;
 plan:=jsonb_build_object('cara',p_cara,'periode_awal',jumlah,'komponen',komponen,'ditetapkan_pada',now());
 awal:=pmb_private.rincian_individual(plan,1,jumlah);
 harga:=p.rincian_biaya||jsonb_build_object('individual',plan,'tagihan_pertama',pmb_private.total_individual(awal),
  'rincian',awal,'semester_1',pmb_private.total_individual(pmb_private.rincian_individual(plan,1,case when p_cara='bulanan' then 6 else 1 end)),
  'proyeksi_studi',case when p_cara='sekaligus' then pmb_private.total_individual(awal) end,
  'pembayaran_bulanan',p_cara='bulanan');
 insert into pmb_private.memo_tarif_individual(pendaftaran_id,dokumen,harga_sebelum,admin_id) values(p.id,dok,p.rincian_biaya,auth.uid());
 update public.pendaftaran set rincian_biaya=harga where id=p.id returning * into p;
 if p.status='diterima' then perform pmb_private.tagihan_pertama_individual(p); end if;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'Ketetapan biaya individual sampai lulus · '||p_cara,auth.uid());
end $$;

create function public.memo_tarif_individual(p_id uuid) returns text language plpgsql stable security definer set search_path='' as $$
begin
 if not public.admin_pmb() then raise exception 'Memo hanya tersedia bagi admin'; end if;
 return (select encode(dokumen,'base64') from pmb_private.memo_tarif_individual where pendaftaran_id=p_id);
end $$;

create function public.tagih_periode_individual(p_id uuid,p_periode integer) returns uuid language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype; plan jsonb; urut integer; t uuid; rinc jsonb; tempo timestamptz; nominal bigint;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 select * into strict p from public.pendaftaran where id=p_id for update;
 plan:=p.rincian_biaya->'individual';
 if plan is null or plan->>'cara'='sekaligus' or p.status<>'diterima' or p.mundur_pada is not null or plan ? 'lulus_pada' then raise exception 'Tidak ada periode lanjutan yang dapat diterbitkan'; end if;
 select id into t from public.tagihan where pendaftaran_id=p.id and jenis='berkala' and urutan=p_periode;
 if found then return t; end if;
 select greatest(coalesce(max(urutan),0),(plan->>'periode_awal')::int)+1 into urut from public.tagihan where pendaftaran_id=p.id and jenis='berkala';
 if p_periode is distinct from urut then raise exception 'Muat ulang untuk melihat periode berikutnya'; end if;
 select jatuh_tempo + make_interval(months=>(urut-1)*case when plan->>'cara'='bulanan' then 1 else 6 end) into strict tempo from public.tagihan where pendaftaran_id=p.id and jenis='kuliah_pertama';
 rinc:=pmb_private.rincian_individual(plan,urut,1); nominal:=pmb_private.total_individual(rinc);
 if not exists(select 1 from jsonb_array_elements(plan->'komponen') x where x->>'basis'='semester' and (x->>'nominal')::bigint>0) then raise exception 'Semua komponen hanya dibayar sekali'; end if;
 insert into public.tagihan(pendaftaran_id,jenis,urutan,nominal,rincian,jatuh_tempo,status) values(p.id,'berkala',urut,nominal,rinc,tempo,case when nominal=0 then 'lunas' else 'belum_bayar' end) returning id into t;
 return t;
end $$;

create function public.selesaikan_tarif_individual(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 select * into strict p from public.pendaftaran where id=p_id for update;
 if p.status<>'diterima' or p.mundur_pada is not null or not(p.rincian_biaya ? 'individual') then raise exception 'Calon tidak memiliki ketetapan aktif'; end if;
 if p.rincian_biaya->'individual' ? 'lulus_pada' then return; end if;
 update public.pendaftaran set rincian_biaya=jsonb_set(rincian_biaya,'{individual,lulus_pada}',to_jsonb(now())) where id=p.id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'Kelulusan dicatat untuk menghentikan tagihan biaya individual.',auth.uid());
end $$;

create function pmb_private.jaga_tarif_individual() returns trigger language plpgsql set search_path='' as $$
begin
 if old.rincian_biaya ? 'individual' and
 ((new.rincian_biaya #- '{individual,lulus_pada}') is distinct from (old.rincian_biaya #- '{individual,lulus_pada}')
 or new.kode_prodi is distinct from old.kode_prodi or new.paket_biaya_id is distinct from old.paket_biaya_id) then
  raise exception 'Calon memiliki ketetapan biaya individual. Periksa memo sebelum mengubah tarif atau paket.';
 end if;
 return new;
end $$;
create trigger jaga_tarif_individual before update of rincian_biaya,kode_prodi,paket_biaya_id on public.pendaftaran for each row execute function pmb_private.jaga_tarif_individual();
CREATE OR REPLACE FUNCTION public.proses_pendaftaran(p_id uuid, p_status text, p_catatan text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 r public.pendaftaran%rowtype;
 v_tagihan public.tagihan%rowtype;
 v_nominal bigint;
 v_tenggat timestamptz;
 v_rincian jsonb;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 select * into r from public.pendaftaran where id=p_id for update;
 if not found or r.status in ('diterima','ditolak') or p_status not in ('diperiksa','diterima','ditolak') then
  raise exception 'Perubahan status tidak valid';
 end if;
 if p_status='diterima' and r.paket_biaya_id is null
    and coalesce(jsonb_array_length(r.rincian_biaya->'jadwal_ipi'),0)>0
    and not (r.rincian_biaya ? 'individual') and r.seleksi_terverifikasi is null then
  raise exception 'Verifikasi dasar potongan SPA sebelum menerima pendaftar';
 end if;
 if p_status='diterima' and r.cara_bayar_s2 is not null
    and not (r.rincian_biaya ? 'individual') and r.verifikasi_biaya_s2 is distinct from true then
  raise exception 'Verifikasi kategori biaya S2 sebelum menerima pendaftar';
 end if;
 if p_status='diterima' and r.paket_biaya_id is not null
    and (r.rincian_biaya->>'menunggu_asesmen')::boolean then
  raise exception 'Tetapkan SKS Anvullen sebelum menerima pendaftar';
 end if;

 update public.pendaftaran set status=p_status,
  diterima_pada=case when p_status='diterima' then now() end where id=p_id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id)
  values(p_id,p_status,coalesce(p_catatan,''),auth.uid());

 if p_status='diterima' then
  if r.rincian_biaya ? 'individual' then
   select * into strict r from public.pendaftaran where id=p_id;
   perform pmb_private.tagihan_pertama_individual(r);
  elsif r.paket_biaya_id is null then
   v_nominal:=(r.rincian_biaya->>'tagihan_pertama')::bigint;
   v_tenggat:=public.batas_tagihan_pertama_pmb(
    r.konfigurasi_id,now(),(r.rincian_biaya->>'pembayaran_bulanan')::boolean);
   v_rincian:=coalesce(r.rincian_biaya->'rincian','[]'::jsonb);
   select * into v_tagihan from public.tagihan
    where pendaftaran_id=p_id and jenis='kuliah_pertama' and urutan=1 for update;
   if found then
    if v_tagihan.status<>'belum_bayar' or v_tagihan.nominal is distinct from v_nominal
       or v_tagihan.nomor_keuangan is not null then
     raise exception 'Tagihan registrasi lama perlu rekonsiliasi Keuangan sebelum calon diterima';
    end if;
    update public.tagihan set jatuh_tempo=v_tenggat,rincian=v_rincian
     where id=v_tagihan.id;
   else
    insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian)
     values(p_id,'kuliah_pertama',v_nominal,v_tenggat,v_rincian);
   end if;
  else
   perform public.terbitkan_tagihan_awal_paket(p_id);
  end if;
 end if;
end $function$;
CREATE OR REPLACE FUNCTION public.terbitkan_tagihan_awal_paket(p_pendaftaran uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.pendaftaran%rowtype;s public.paket_biaya_pmb%rowtype;nominal bigint;rinc jsonb;ipi_tertagih bigint;dana_tertagih bigint;ipi_snapshot bigint;dana_snapshot bigint;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if p.rincian_biaya ? 'individual' then perform pmb_private.tagihan_pertama_individual(p); return; end if;
 if p.status<>'diterima' or p.paket_biaya_id is null then raise exception 'Paket belum diterima'; end if;
 select * into s from public.paket_biaya_pmb where id=p.paket_biaya_id;
 if s.tunggu_hasil and p.hasil_pembiayaan='menunggu' then return; end if;
 if s.jalur='rpl' and p.sks_anvullen is null then raise exception 'Tetapkan SKS Anvullen lebih dulu'; end if;
 select coalesce(sum(t.nominal),0),coalesce(sum((select sum((x->>'nominal')::bigint) from jsonb_array_elements(t.rincian) x where x->>'kode'='kemahasiswaan')),0)
 into ipi_tertagih,dana_tertagih from public.tagihan t where t.pendaftaran_id=p.id and t.jenis='ipi';
 ipi_tertagih:=ipi_tertagih-dana_tertagih;
 ipi_snapshot:=(p.rincian_biaya->>'ipi_awal')::bigint;
 dana_snapshot:=coalesce((p.rincian_biaya->>'kemahasiswaan')::bigint,0);
 if (ipi_tertagih>0 and ipi_tertagih<>ipi_snapshot) or (dana_tertagih>0 and dana_tertagih<>dana_snapshot) then raise exception 'Tagihan IPI berbeda dari paket hasil. Perlu penyesuaian Keuangan.'; end if;
 nominal:=(p.rincian_biaya->>'tagihan_pertama')::bigint-ipi_tertagih-dana_tertagih;
 select coalesce(jsonb_agg(x order by n),'[]'::jsonb) into rinc from jsonb_array_elements(p.rincian_biaya->'rincian') with ordinality r(x,n)
 where (ipi_tertagih=0 or x->>'kode'<>'ipi') and (dana_tertagih=0 or x->>'kode'<>'kemahasiswaan');
 if s.biaya_daftar>0 and not (p.rincian_biaya ? 'verifikasi_tarif_kip') then insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(p.id,'pendaftaran',s.biaya_daftar,now()+interval '7 days',jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',s.biaya_daftar)),s.pembayar) on conflict(pendaftaran_id,jenis,urutan) do nothing; end if;
 if nominal>0 then insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(p.id,'kuliah_pertama',nominal,public.batas_tagihan_pertama_pmb(p.konfigurasi_id,coalesce(p.diterima_pada,now()),s.satuan_berkala='bulan'),rinc,s.pembayar) on conflict(pendaftaran_id,jenis,urutan) do nothing; end if;
end $function$;
CREATE OR REPLACE FUNCTION public.terbitkan_tagihan_berkala_paket(p_pendaftaran uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.pendaftaran%rowtype;s public.paket_biaya_pmb%rowtype;k public.konfigurasi_pmb%rowtype;urut int;v uuid;tempo timestamptz;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if p.rincian_biaya ? 'individual' then raise exception 'Gunakan tagihan periode skema individual'; end if;
 if not found or p.status<>'diterima' or p.paket_biaya_id is null then raise exception 'Pendaftaran belum diterima'; end if;
 select * into s from public.paket_biaya_pmb where id=p.paket_biaya_id;
 if p.hasil_pembiayaan='menunggu' or s.biaya_berkala=0 then raise exception 'Belum ada tagihan berkala untuk paket ini'; end if;
 if not exists(select 1 from public.tagihan where pendaftaran_id=p.id and jenis='kuliah_pertama') then raise exception 'Terbitkan tagihan pertama dahulu'; end if;
 select * into k from public.konfigurasi_pmb where id=p.konfigurasi_id;
 select greatest(coalesce(max(urutan),1),case when s.satuan_berkala='bulan' then coalesce((p.rincian_biaya->>'bulan_awal')::integer,s.bulan_awal) else 1 end)+1 into urut from public.tagihan where pendaftaran_id=p.id and jenis='berkala';
 tempo:=case when s.satuan_berkala='bulan' then (make_timestamptz(extract(year from k.selesai)::int,8,1,0,0,0,'Asia/Jakarta')+make_interval(months=>urut)) - interval '1 second' else p.diterima_pada+case s.satuan_berkala when 'semester' then make_interval(months=>6*(urut-1)) else make_interval(years=>urut-1) end+interval '30 days' end;
 if tempo>now()+interval '35 days' then raise exception 'Periode tagihan berikutnya belum mendekati jatuh tempo'; end if;
 insert into public.tagihan(pendaftaran_id,jenis,urutan,nominal,jatuh_tempo,rincian,pembayar)
 values(p.id,'berkala',urut,s.biaya_berkala,tempo,jsonb_build_array(jsonb_build_object('kode','berkala_'||urut,'nama',case when s.satuan_berkala='bulan' then 'SPP '||(array['Agustus','September','Oktober','November','Desember','Januari','Februari','Maret','April','Mei','Juni','Juli'])[((urut-1)%12)+1] else 'SPP periode '||urut end,'nominal',s.biaya_berkala)),s.pembayar) returning id into v;
 return v;
end $function$;
revoke all on function pmb_private.rincian_individual(jsonb,integer,integer) from public,anon,authenticated;
revoke all on function pmb_private.total_individual(jsonb) from public,anon,authenticated;
revoke all on function pmb_private.tagihan_pertama_individual(public.pendaftaran) from public,anon,authenticated;
revoke all on function pmb_private.jaga_tarif_individual() from public,anon,authenticated;
revoke all on function public.tetapkan_tarif_individual(uuid,text,boolean,jsonb,text) from public,anon;
grant execute on function public.tetapkan_tarif_individual(uuid,text,boolean,jsonb,text) to authenticated;
revoke all on function public.memo_tarif_individual(uuid) from public,anon;
grant execute on function public.memo_tarif_individual(uuid) to authenticated;
revoke all on function public.tagih_periode_individual(uuid,integer) from public,anon;
grant execute on function public.tagih_periode_individual(uuid,integer) to authenticated;
revoke all on function public.selesaikan_tarif_individual(uuid) from public,anon;
grant execute on function public.selesaikan_tarif_individual(uuid) to authenticated;

-- An explicitly waived first bill counts as settled for NIM eligibility.
CREATE OR REPLACE FUNCTION public.saran_nim_pmb(p_pendaftaran uuid)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_prefix text;v_kelas text;v_urut integer;v_hasil text;
begin
 select right(k.tahun_akademik_mulai::text,2)||s.kode_jenjang_nim||s.kode_prodi_nim||s.kode_fakultas_nim,
  case when b.kelas='karyawan' then '1' else '0' end,p.hasil_pembiayaan
 into v_prefix,v_kelas,v_hasil
 from public.pendaftaran p join public.konfigurasi_pmb k on k.id=p.konfigurasi_id
 join public.program_studi s on s.kode=p.kode_prodi
 left join public.paket_biaya_pmb b on b.id=p.paket_biaya_id
 where p.id=p_pendaftaran and p.status='diterima' and p.mundur_pada is null;
 if v_prefix is null or length(v_prefix)<>5 then raise exception 'Kode NIM program studi atau tahun akademik belum lengkap'; end if;
 if exists(select 1 from public.penerbitan_nim_pmb where pendaftaran_id=p_pendaftaran) then
  raise exception 'Pendaftaran ini sudah memiliki riwayat NIM'; end if;
 if v_hasil='menunggu' then raise exception 'Keputusan pembiayaan calon masih menunggu'; end if;
 if v_hasil is distinct from 'lolos' and not exists (
  select 1 from public.tagihan where pendaftaran_id=p_pendaftaran and jenis='kuliah_pertama'
   and pembayar='calon' and (nominal>0 or status='lunas' and exists(
    select 1 from public.pendaftaran m where m.id=p_pendaftaran and m.rincian_biaya ? 'individual'))
 ) then raise exception 'Tagihan kuliah pertama belum tersedia'; end if;
 if exists(select 1 from public.tagihan where pendaftaran_id=p_pendaftaran and jenis='kuliah_pertama'
  and pembayar='calon' and nominal>0 and status<>'lunas') then
  raise exception 'Pembayaran kuliah pertama belum sah'; end if;
 select g into v_urut from generate_series(1,999) g where not exists (
  select 1 from public.penerbitan_nim_pmb n where n.status_nim='berlaku'
   and left(n.nim,5)=v_prefix and right(n.nim,3)=lpad(g::text,3,'0')
 ) order by g limit 1;
 if v_urut is null then raise exception 'Nomor urut NIM untuk prodi ini sudah penuh'; end if;
 return v_prefix||v_kelas||lpad(v_urut::text,3,'0');
end $function$;
