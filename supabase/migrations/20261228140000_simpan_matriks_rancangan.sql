create function public.simpan_matriks_rancangan_pmb(p_konfigurasi uuid,p_gelombang uuid,p_perubahan jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare g uuid; item jsonb;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin yang dapat menyimpan.'; end if;
 perform 1 from public.konfigurasi_pmb where id=p_konfigurasi and status='rancangan' for update;
 if not found then raise exception 'Buat rancangan koreksi sebelum mengubah matriks.'; end if;
 if jsonb_typeof(p_perubahan) is distinct from 'array' or jsonb_array_length(p_perubahan)>2000 then raise exception 'Perubahan tidak valid.'; end if;
 if not exists(select 1 from public.gelombang_pmb where konfigurasi_id=p_konfigurasi and (p_gelombang is null or id=p_gelombang)) then raise exception 'Gelombang tidak ditemukan.'; end if;
 for g in select id from public.gelombang_pmb where konfigurasi_id=p_konfigurasi and (p_gelombang is null or id=p_gelombang) order by id for update loop
  for item in select value from jsonb_array_elements(p_perubahan) loop
   perform public.atur_matriks_pmb(g,item->>'key',(item->>'open')::boolean,(item->>'method')::boolean);
  end loop;
 end loop;
end $$;
revoke all on function public.simpan_matriks_rancangan_pmb(uuid,uuid,jsonb) from public,anon;
grant execute on function public.simpan_matriks_rancangan_pmb(uuid,uuid,jsonb) to authenticated;