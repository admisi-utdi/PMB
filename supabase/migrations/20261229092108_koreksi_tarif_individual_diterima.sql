create table pmb_private.revisi_tarif_individual (
 id uuid primary key default gen_random_uuid(),
 jurnal_id uuid not null references public.rekonsiliasi_penerimaan_pmb(id) on delete cascade,
 pendaftaran_id uuid not null references public.pendaftaran(id) on delete cascade,
 admin_id uuid not null references public.pengguna(id),
 harga_lama jsonb not null,harga_baru jsonb not null,memo_lama bytea not null,memo_baru bytea not null,
 alasan text not null,dibuat_pada timestamptz not null default now(),transaksi_db bigint not null default txid_current()
);
alter table pmb_private.revisi_tarif_individual enable row level security;
create index revisi_tarif_individual_transaksi on pmb_private.revisi_tarif_individual(pendaftaran_id,transaksi_db);
revoke all on pmb_private.revisi_tarif_individual from public,anon,authenticated;

create or replace function pmb_private.jaga_tarif_individual() returns trigger language plpgsql set search_path='' as $$
begin
 if old.rincian_biaya ? 'individual' and ((new.rincian_biaya #- '{individual,lulus_pada}') is distinct from (old.rincian_biaya #- '{individual,lulus_pada}') or new.kode_prodi is distinct from old.kode_prodi or new.paket_biaya_id is distinct from old.paket_biaya_id) then
  if not(public.admin_pmb() and (
   (new.rincian_biaya->'individual'=old.rincian_biaya->'individual' and exists(select 1 from public.rekonsiliasi_penerimaan_pmb r where r.pendaftaran_id=old.id and r.transaksi_db=txid_current() and r.admin_id=auth.uid()))
   or exists(select 1 from pmb_private.revisi_tarif_individual r where r.pendaftaran_id=old.id and r.transaksi_db=txid_current() and r.admin_id=auth.uid() and r.harga_lama=old.rincian_biaya and r.harga_baru=new.rincian_biaya and new.kode_prodi=old.kode_prodi and new.paket_biaya_id is not distinct from old.paket_biaya_id)
  )) then raise exception 'Koreksi biaya khusus harus melalui pratinjau dan rekonsiliasi Admin'; end if;
 end if;
 return new;
end $$;

create function public.koreksi_tarif_khusus_pmb(p_data jsonb,p_memo text,p_pratinjau boolean default true,p_sidik text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
#variable_conflict use_variable
declare p public.pendaftaran%rowtype;m pmb_private.memo_tarif_individual%rowtype;t public.tagihan%rowtype;b record;
 cara text;jumlah int;parts jsonb:='[]';item jsonb;plan jsonb;harga jsonb;awal jsonb;dok bytea;lama jsonb;baru jsonb:='[]';rinc jsonb;
 nominal bigint;kredit bigint;tersedia bigint;saldo bigint;sisa bigint;total bigint:=0;dialih bigint:=0;jurnal uuid;sidik text;hasil jsonb;
begin
 if not public.admin_pmb() then raise exception 'Koreksi tarif hanya untuk Admin aktif'; end if;
 if jsonb_typeof(p_data) is distinct from 'object' or p_pratinjau is null then raise exception 'Data koreksi tidak valid'; end if;
 if length(trim(coalesce(p_data->>'alasan',''))) not between 10 and 2000 then raise exception 'Isi alasan koreksi 10 sampai 2000 karakter'; end if;
 cara:=p_data->>'cara';
 if cara is null or cara not in('bulanan','semesteran','sekaligus') or jsonb_typeof(p_data->'tiga_bulan') is distinct from 'boolean' or (cara<>'bulanan' and (p_data->>'tiga_bulan')::boolean) then raise exception 'Cara bayar tidak valid'; end if;
 jumlah:=case when cara='bulanan' and (p_data->>'tiga_bulan')::boolean then 3 else 1 end;
 if jsonb_typeof(p_data->'komponen') is distinct from 'array' or jsonb_array_length(p_data->'komponen') not between 1 and 20 then raise exception 'Isi 1 sampai 20 komponen'; end if;
 for item in select value from jsonb_array_elements(p_data->'komponen') loop
  if nullif(trim(item->>'nama'),'') is null or length(trim(item->>'nama'))>80 or coalesce(item->>'basis','') not in('sekali','semester') or (cara='sekaligus' and item->>'basis'<>'sekali') or coalesce(item->>'nominal','') !~ '^[0-9]{1,10}$' then raise exception 'Periksa nama, dasar nominal, dan nilai komponen'; end if;
  if exists(select 1 from jsonb_array_elements(parts) x where lower(x->>'nama')=lower(trim(item->>'nama'))) then raise exception 'Nama komponen harus berbeda'; end if;
  parts:=parts||jsonb_build_array(jsonb_build_object('nama',trim(item->>'nama'),'basis',item->>'basis','nominal',(item->>'nominal')::bigint));
 end loop;
 if p_memo is null or length(p_memo)>2796204 then raise exception 'Unggah memo koreksi PDF maksimal 2 MB'; end if;
 dok:=decode(p_memo,'base64');
 if octet_length(dok) not between 8 and 2097152 or substring(dok from 1 for 5)<>convert_to('%PDF-','UTF8') or position(convert_to('%%EOF','UTF8') in substring(dok from greatest(1,octet_length(dok)-1024)))=0 then raise exception 'Memo PDF tidak lengkap'; end if;
 select * into strict p from public.pendaftaran where id=(p_data->>'id')::uuid for update;
 if p.status<>'diterima' or p.mundur_pada is not null or not(p.rincian_biaya ? 'individual') or p.rincian_biaya->'individual' ? 'lulus_pada' then raise exception 'Koreksi hanya untuk biaya khusus calon diterima yang masih aktif'; end if;
 select * into strict m from pmb_private.memo_tarif_individual where pendaftaran_id=p.id for update;
 perform 1 from public.tagihan where pendaftaran_id=p.id and aktif order by id for update;
 if exists(select 1 from public.tagihan where pendaftaran_id=p.id and aktif and jenis='ipi') then raise exception 'Periksa tagihan IPI terpisah dengan Keuangan dahulu'; end if;
 if exists(select 1 from public.tagihan where pendaftaran_id=p.id and aktif and jenis='berkala') and (cara is distinct from p.rincian_biaya->'individual'->>'cara' or jumlah is distinct from (p.rincian_biaya->'individual'->>'periode_awal')::int) then raise exception 'Tagihan lanjutan sudah terbit. Koreksi nominal diperbolehkan; cara bayar dan cakupan tagihan awal tetap mengikuti ketetapan yang berjalan'; end if;
 if parts=p.rincian_biaya->'individual'->'komponen' and cara=p.rincian_biaya->'individual'->>'cara' and jumlah=(p.rincian_biaya->'individual'->>'periode_awal')::int then raise exception 'Belum ada perubahan tarif'; end if;
 select * into strict t from public.tagihan where pendaftaran_id=p.id and aktif and jenis='kuliah_pertama' and urutan=1;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into lama from public.tagihan x where pendaftaran_id=p.id and aktif;
 select coalesce(s.nominal,0) into saldo from (select 1) x left join public.saldo_pengalihan_pmb s on s.pendaftaran_id=p.id;
 if not p_pratinjau then
  insert into public.saldo_pengalihan_pmb(pendaftaran_id) values(p.id) on conflict do nothing;
  select s.nominal into saldo from public.saldo_pengalihan_pmb s where s.pendaftaran_id=p.id for update;
 end if;
 select saldo+coalesce(sum(case when x.status='lunas' then x.nominal else x.kredit_pengalihan end),0) into tersedia from public.tagihan x where x.pendaftaran_id=p.id and x.aktif and x.jenis in('kuliah_pertama','berkala') and x.pembayar='calon';
 -- Fingerprint adalah pemeriksaan versi data, bukan penyimpanan sandi/token.
 sidik:=md5(to_jsonb(p)::text||lama::text||saldo::text||parts::text||cara||jumlah::text||md5(p_memo)||trim(p_data->>'alasan'));
 if not p_pratinjau and (p_sidik is distinct from sidik or coalesce((p_data->>'konfirmasi')::boolean,false) is not true) then raise exception 'Data berubah atau konfirmasi belum dicentang. Buka pratinjau lagi'; end if;
 plan:=jsonb_build_object('cara',cara,'periode_awal',jumlah,'komponen',parts,'ditetapkan_pada',p.rincian_biaya->'individual'->'ditetapkan_pada','dikoreksi_pada',now());
 awal:=pmb_private.rincian_individual(plan,1,jumlah);
 harga:=p.rincian_biaya||jsonb_build_object('individual',plan,'rincian',awal,'tagihan_pertama',pmb_private.total_individual(awal),'semester_1',pmb_private.total_individual(pmb_private.rincian_individual(plan,1,case when cara='bulanan' then 6 else 1 end)),'pembayaran_bulanan',cara='bulanan','proyeksi_studi',case when cara='sekaligus' then pmb_private.total_individual(awal) end);
 sisa:=tersedia;
 for b in select x.jenis,x.urutan,x.jatuh_tempo,x.nominal as nominal_lama from public.tagihan x where x.pendaftaran_id=p.id and x.aktif and x.jenis in('kuliah_pertama','berkala') order by case when x.jenis='kuliah_pertama' then 0 else 1 end,x.urutan loop
  rinc:=case when b.jenis='kuliah_pertama' then awal else pmb_private.rincian_individual(plan,b.urutan,1) end;
  nominal:=pmb_private.total_individual(rinc);kredit:=least(sisa,nominal);sisa:=sisa-kredit;total:=total+nominal;dialih:=dialih+kredit;
  baru:=baru||jsonb_build_array(jsonb_build_object('jenis',b.jenis,'urutan',b.urutan,'jatuh_tempo',b.jatuh_tempo,'nominal_lama',b.nominal_lama,'nominal',nominal,'rincian',rinc,'kredit_pengalihan',kredit,'status',case when kredit=nominal then 'lunas' else 'belum_bayar' end));
 end loop;
 hasil:=jsonb_build_object('sidik',sidik,'tagihan',baru,'tersedia',tersedia,'dialihkan',dialih,'kekurangan',total-dialih,'kelebihan',sisa,'tagihan_awal_lama',p.rincian_biaya->'tagihan_pertama','tagihan_awal_baru',harga->'tagihan_pertama');
 if p_pratinjau then return hasil; end if;
 insert into public.rekonsiliasi_penerimaan_pmb(pendaftaran_id,admin_id,alasan,sebelum,tagihan_lama,pembayaran_asli)
 values(p.id,auth.uid(),'Koreksi tarif khusus · '||trim(p_data->>'alasan'),to_jsonb(p),lama,coalesce((select jsonb_agg(to_jsonb(r) order by r.dicatat_pada,r.id) from public.riwayat_verifikasi_pembayaran_pmb r where r.tagihan_id in(select id from public.tagihan where pendaftaran_id=p.id and aktif)),'[]')) returning id into jurnal;
 insert into pmb_private.revisi_tarif_individual(jurnal_id,pendaftaran_id,admin_id,harga_lama,harga_baru,memo_lama,memo_baru,alasan) values(jurnal,p.id,auth.uid(),p.rincian_biaya,harga,m.dokumen,dok,trim(p_data->>'alasan'));
 update public.pendaftaran set rincian_biaya=harga where id=p.id;
 update pmb_private.memo_tarif_individual set dokumen=dok,admin_id=auth.uid(),dibuat_pada=now(),alasan=trim(p_data->>'alasan'),drive_tersimpan_pada=null where pendaftaran_id=p.id;
 update public.tagihan set aktif=false where pendaftaran_id=p.id and aktif and jenis in('kuliah_pertama','berkala');
 for item in select value from jsonb_array_elements(baru) loop
  insert into public.tagihan(pendaftaran_id,jenis,urutan,jatuh_tempo,nominal,rincian,kredit_pengalihan,status,pembayar)
  values(p.id,item->>'jenis',(item->>'urutan')::int,(item->>'jatuh_tempo')::timestamptz,(item->>'nominal')::bigint,item->'rincian',(item->>'kredit_pengalihan')::bigint,item->>'status','calon');
 end loop;
 update public.saldo_pengalihan_pmb set nominal=sisa where pendaftaran_id=p.id;
 if total>dialih then update public.penerbitan_nim_pmb set diaktivasi_pada=null,perlu_pdf_ulang=true,verifikasi_token=gen_random_uuid() where pendaftaran_id=p.id and status_nim='berlaku'; end if;
 insert into public.surat_penerimaan_pmb(pendaftaran_id,revisi_diminta) values(p.id,1) on conflict(pendaftaran_id) do update set revisi_diminta=public.surat_penerimaan_pmb.revisi_diminta+1,verifikasi_token=gen_random_uuid();
 insert into public.antrean_penataan_drive_pmb(pendaftaran_id) values(p.id) on conflict(pendaftaran_id) do update set versi=public.antrean_penataan_drive_pmb.versi+1,status=case when public.antrean_penataan_drive_pmb.status='diproses' then 'diproses' else 'menunggu' end,coba_pada=now();
 update public.rekonsiliasi_penerimaan_pmb set sesudah=to_jsonb(p)||jsonb_build_object('rincian_biaya',harga),tagihan_baru=coalesce((select jsonb_agg(to_jsonb(x) order by jenis,urutan) from public.tagihan x where pendaftaran_id=p.id and aktif),'[]'),tersedia=tersedia,dialihkan=dialih,kekurangan=total-dialih,kelebihan=sisa where id=jurnal;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'Koreksi biaya khusus · '||trim(p_data->>'alasan'),auth.uid());
 return hasil;
end $$;
revoke all on function public.koreksi_tarif_khusus_pmb(jsonb,text,boolean,text) from public,anon;
grant execute on function public.koreksi_tarif_khusus_pmb(jsonb,text,boolean,text) to authenticated;

create function public.selesaikan_sinkron_memo_khusus(p_id uuid,p_drive text,p_memo text) returns void
language plpgsql security definer set search_path='' as $$
begin
 update pmb_private.memo_tarif_individual set drive_tersimpan_pada=now() where pendaftaran_id=p_id and drive_id=p_drive and dokumen=decode(p_memo,'base64');
 if not found then raise exception 'Memo berubah saat sinkronisasi. Ulangi sinkronisasi memo terbaru'; end if;
end $$;
revoke all on function public.selesaikan_sinkron_memo_khusus(uuid,text,text) from public,anon,authenticated;
grant execute on function public.selesaikan_sinkron_memo_khusus(uuid,text,text) to service_role;
