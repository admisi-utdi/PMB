-- Penetapan dapat memilih salah satu dari dua prodi Web KIP yang sudah
-- disesuaikan dengan PMB. Perubahan prodi dan penetapan terjadi atomik;
-- pemindahan prodi PMB serta pemeriksaan kuota tetap dijalankan oleh trigger.
create function public.tetapkan_seleksi_kip_prodi(
 p_id uuid,p_revisi uuid,p_jenis text,p_nilai numeric,
 p_jadwal timestamptz,p_hasil text,p_catatan text,p_prodi text
) returns uuid
language plpgsql security definer set search_path='' as $$
declare versi uuid; c record; s pmb_private.kip_seleksi_pmb%rowtype;
begin
 if auth.uid() is null or public.admin_pmb() is not true then
  raise exception 'Penetapan KIP hanya untuk Admin aktif';
 end if;
 if p_prodi is null or btrim(p_prodi)='' then
  raise exception 'Pilih prodi penetapan KIP';
 end if;
 versi:=public.simpan_penilaian_kip_pmb(p_id,p_revisi,p_nilai,p_jadwal,p_hasil,p_catatan,p_jenis);
 select * into c from pmb_private.kip_calon_terdaftar where id=p_id;
 select * into s from pmb_private.kip_seleksi_pmb where pendaftaran_id=p_id for update;
 if s.dicalonkan_pada is null or s.ditetapkan_pada is not null or s.mundur_pada is not null
  or (p_prodi is distinct from c.kode_prodi and p_prodi is distinct from c.kode_prodi_2)
  or not exists(select 1 from pmb_private.kip_portal_pmb where (tahun,nik)=(c.tahun,c.nik))
  or (select count(*) from pmb_private.kip_calon_terdaftar x
      where (x.tahun,x.nik)=(c.tahun,c.nik) and x.mundur_pada is null)<>1 then
  raise exception 'Penetapan memerlukan pencalonan dan salah satu prodi yang cocok dengan Web KIP';
 end if;
 if not pmb_private.berkas_kip_siap(p_id) then
  raise exception 'Periksa berkas pencalonan terlebih dahulu';
 end if;
 update pmb_private.kip_seleksi_pmb
  set prodi_dicalonkan=p_prodi,ditetapkan_pada=now(),ditetapkan_oleh=auth.uid()
  where pendaftaran_id=p_id;
 return versi;
end $$;
revoke all on function public.tetapkan_seleksi_kip_prodi(uuid,uuid,text,numeric,timestamptz,text,text,text) from public,anon;
grant execute on function public.tetapkan_seleksi_kip_prodi(uuid,uuid,text,numeric,timestamptz,text,text,text) to authenticated;
notify pgrst,'reload schema';
