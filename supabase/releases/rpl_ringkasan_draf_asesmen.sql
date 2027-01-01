-- Kirim bobot yang tersimpan dan pilihan nilai aktif melalui akses draf Kaprodi.
do $$
declare
  kode text := pg_get_functiondef('public.rpl_draf_asesmen(uuid)'::regprocedure);
  pola_bobot constant text := '''nilai'',am.nilai_huruf,';
  pola_skala constant text := '''mataKuliah'',(';
begin
  if strpos(kode,pola_bobot)=0 or strpos(kode,pola_skala)=0 then
    raise exception 'Struktur draf asesmen berubah.';
  end if;
  kode:=replace(kode,pola_bobot,pola_bobot||'''bobot'',am.bobot_nilai,');
  kode:=replace(kode,pola_skala,
    '''skalaNilai'',(select coalesce(jsonb_agg(s.huruf order by s.bobot desc,s.huruf),''[]''::jsonb)
      from pmb_private.rpl_skala_nilai s where s.aktif),'||pola_skala);
  execute kode;
end $$;

-- Pertahankan RPC simpan lama. Panggilan ini mengembalikan bobot yang baru disimpan.
create function public.rpl_simpan_penilaian_dan_bobot(
  p_asesmen uuid,p_mata_kuliah uuid,p_jenis text,p_bukti text,p_sks_lama integer,p_nilai text,p_catatan text
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
  baris uuid;
  bobot numeric;
begin
  baris:=public.rpl_simpan_penilaian_mk(p_asesmen,p_mata_kuliah,p_jenis,p_bukti,p_sks_lama,p_nilai,p_catatan);
  select bobot_nilai into strict bobot from pmb_private.rpl_asesmen_mk where id=baris;
  return jsonb_build_object('bobot',bobot);
end $$;
revoke all on function public.rpl_simpan_penilaian_dan_bobot(uuid,uuid,text,text,integer,text,text) from public,anon;
grant execute on function public.rpl_simpan_penilaian_dan_bobot(uuid,uuid,text,text,integer,text,text) to authenticated;
