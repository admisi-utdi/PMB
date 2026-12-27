alter table public.data_awal_pendaftaran
 add column nisn text check (nisn is null or nisn ~ '^[0-9]{10}$');

alter table public.registrasi_lanjutan
 add column ayah_meninggal boolean not null default false,
 add column ibu_meninggal boolean not null default false;

alter function public.kirim_pendaftaran_tahap2(jsonb,jsonb)
 rename to kirim_pendaftaran_tahap2_sebelum_nisn;
revoke all on function public.kirim_pendaftaran_tahap2_sebelum_nisn(jsonb,jsonb)
 from public,anon,authenticated;

create function public.kirim_pendaftaran_tahap2(p_data jsonb,p_harga jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
 calon_id uuid;
 nisn_baru text := nullif(trim(p_data->>'nisn'),'');
begin
 if nisn_baru is not null and nisn_baru !~ '^[0-9]{10}$' then
  raise exception 'NISN harus terdiri dari 10 angka';
 end if;
 calon_id := public.kirim_pendaftaran_tahap2_sebelum_nisn(p_data,p_harga);
 update public.data_awal_pendaftaran set nisn=nisn_baru where pendaftaran_id=calon_id;
 return calon_id;
end $$;
revoke all on function public.kirim_pendaftaran_tahap2(jsonb,jsonb) from public,anon;
grant execute on function public.kirim_pendaftaran_tahap2(jsonb,jsonb) to authenticated;

alter function public.simpan_registrasi_lanjutan(uuid,jsonb)
 rename to simpan_registrasi_lanjutan_sebelum_status_keluarga;
revoke all on function public.simpan_registrasi_lanjutan_sebelum_status_keluarga(uuid,jsonb)
 from public,anon,authenticated;

create function public.simpan_registrasi_lanjutan(p_pendaftaran uuid,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 ayah_wafat boolean := coalesce(p_data->>'ayah_meninggal'='true',false);
 ibu_wafat boolean := coalesce(p_data->>'ibu_meninggal'='true',false);
begin
 if ayah_wafat then
  p_data := p_data - array['telepon_ayah','pekerjaan_ayah','penghasilan_ayah','alamat_ayah','desa_kelurahan_ayah','kecamatan_ayah','kabupaten_ayah','provinsi_ayah'];
 end if;
 if ibu_wafat then
  p_data := p_data - array['telepon_ibu','pekerjaan_ibu','penghasilan_ibu','alamat_ibu','desa_kelurahan_ibu','kecamatan_ibu','kabupaten_ibu','provinsi_ibu'];
 end if;
 perform public.simpan_registrasi_lanjutan_sebelum_status_keluarga(p_pendaftaran,p_data);
 update public.registrasi_lanjutan
 set ayah_meninggal=ayah_wafat,ibu_meninggal=ibu_wafat
 where pendaftaran_id=p_pendaftaran;
end $$;
revoke all on function public.simpan_registrasi_lanjutan(uuid,jsonb) from public,anon;
grant execute on function public.simpan_registrasi_lanjutan(uuid,jsonb) to authenticated;
