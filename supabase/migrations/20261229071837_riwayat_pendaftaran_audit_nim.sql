-- Tambahkan peristiwa pendaftaran pada audit baca-saja, tanpa mengubah alokasi NIM.
create or replace function public.audit_urutan_nim_pmb(p_tahun integer,p_prodi text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare prefix text;hasil jsonb;
begin
 if not public.admin_pmb() then raise exception 'Audit NIM hanya untuk Admin aktif'; end if;
 if p_tahun is null or p_tahun not between 2000 and 2099 then raise exception 'Tahun akademik tidak valid'; end if;
 select right(p_tahun::text,2)||s.kode_jenjang_nim||s.kode_prodi_nim||s.kode_fakultas_nim into prefix
 from public.program_studi s where s.kode=p_prodi;
 if prefix is null or prefix !~ '^[0-9]{5}$' then raise exception 'Prodi atau format NIM belum tersedia'; end if;
 with sumber as (
  select n.nim,p.nama,p.nomor as nomor_daftar,p.id as pendaftaran_id,n.status_nim as status,'penerbitan' as sumber,
   n.diterbitkan_pada,n.diaktivasi_pada,n.dilepas_pada,n.alasan_pelepasan as alasan
  from public.penerbitan_nim_pmb n join public.pendaftaran p on p.id=n.pendaftaran_id where left(n.nim,5)=prefix
  union all
  select n.nim,p.nama,p.nomor,p.id,'dicadangkan','koreksi',
   nullif(n.data_lama->>'diterbitkan_pada','')::timestamptz,
   nullif(n.data_lama->>'diaktivasi_pada','')::timestamptz,n.dibuat_pada,'NIM lama tersimpan setelah koreksi penerimaan'
  from pmb_private.nim_sebelum_koreksi n join public.pendaftaran p on p.id=n.pendaftaran_id where left(n.nim,5)=prefix
 ), detail as (
  select n.*,p.dikirim_pada,
   (select jsonb_build_object('status',t.status,'nominal',t.nominal,'divalidasi_pada',t.divalidasi_pada,'metode',t.metode_pelunasan)
    from public.tagihan t where t.pendaftaran_id=p.id and t.aktif and t.jenis='pendaftaran'
    order by t.urutan,t.id limit 1) as pembayaran_pendaftaran,
   (select jsonb_build_object('status',t.status,'nominal',t.nominal,'divalidasi_pada',t.divalidasi_pada,'metode',t.metode_pelunasan)
    from public.tagihan t where t.pendaftaran_id=p.id and t.aktif and t.jenis='kuliah_pertama'
    order by t.urutan,t.id limit 1) as pembayaran_registrasi,
   coalesce((select jsonb_agg(jsonb_build_object(
     'dari',coalesce(a.nama,k.sebelum->>'prodi'),'ke',coalesce(b.nama,k.sesudah->>'prodi'),'dicatat_pada',k.dicatat_pada
    ) order by k.dicatat_pada,k.id)
    from public.koreksi_pilihan_pmb k
    left join public.program_studi a on a.kode=k.sebelum->>'prodi'
    left join public.program_studi b on b.kode=k.sesudah->>'prodi'
    where k.pendaftaran_id=p.id and nullif(k.sebelum->>'prodi','') is not null
     and nullif(k.sesudah->>'prodi','') is not null and k.sebelum->>'prodi'<>k.sesudah->>'prodi'
   ),'[]'::jsonb) as pindah_prodi
  from sumber n join public.pendaftaran p on p.id=n.pendaftaran_id
 )
 select jsonb_build_object('prefix',prefix,'rekam',coalesce(jsonb_agg(to_jsonb(r) order by r.nim,r.sumber),'[]'::jsonb)) into hasil from detail r;
 return hasil;
end $$;
revoke all on function public.audit_urutan_nim_pmb(integer,text) from public,anon;
grant execute on function public.audit_urutan_nim_pmb(integer,text) to authenticated;
