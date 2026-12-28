-- Ketetapan baru hanya dibuat sebelum keputusan DITERIMA, termasuk jika ada permintaan bersamaan.
create or replace function public.tetapkan_biaya_khusus_calon(p_id uuid,p_cara text,p_tiga_bulan boolean,p_komponen jsonb,p_memo text,p_alasan text)
returns void language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype; dok bytea; item jsonb; plan jsonb; awal jsonb; jumlah integer; harga jsonb; komponen jsonb:='[]';
begin
 if not public.admin_pmb() then raise exception 'Hanya admin yang dapat menetapkan biaya khusus'; end if;
 if p_alasan is null or length(trim(p_alasan)) not between 10 and 2000 then raise exception 'Isi alasan sesuai memo (10 sampai 2000 karakter)'; end if;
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
 if p.status='diterima' then raise exception 'Biaya khusus terkunci setelah calon diterima'; end if;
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
 insert into pmb_private.memo_tarif_individual(pendaftaran_id,dokumen,harga_sebelum,admin_id,alasan) values(p.id,dok,p.rincian_biaya,auth.uid(),trim(p_alasan));
 update public.pendaftaran set rincian_biaya=harga where id=p.id returning * into p;
 if p.status='diterima' then perform pmb_private.tagihan_pertama_individual(p); end if;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'Ketetapan biaya individual sampai lulus · '||p_cara||' · Alasan: '||trim(p_alasan),auth.uid());
end $$;

revoke all on function public.tetapkan_biaya_khusus_calon(uuid,text,boolean,jsonb,text,text) from public,anon;
grant execute on function public.tetapkan_biaya_khusus_calon(uuid,text,boolean,jsonb,text,text) to authenticated;
revoke all on function public.tetapkan_tarif_individual(uuid,text,boolean,jsonb,text) from public,anon,authenticated;
