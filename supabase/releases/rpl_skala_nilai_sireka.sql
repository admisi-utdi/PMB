-- Ambang nilai dari daftar Pak Kuindra. Bobot mengikuti rujukan SiReKa.
alter table pmb_private.rpl_skala_nilai
  add column kategori text,
  add column min_nilai numeric(5,2) check (min_nilai between 0 and 100);

with skala(huruf,bobot,kategori,min_nilai) as (values
  ('A', 4.00, 'Sangat baik', 80),
  ('A-',3.50, 'Lebih baik', 70),
  ('B', 3.00, 'Baik', 60),
  ('B-',2.50, 'Lebih cukup', 50),
  ('C', 2.00, 'Cukup', 40),
  ('C-',1.50, 'Kurang', 30),
  ('D', 1.00, 'Kurang sekali', 20),
  ('E', 0.00, 'Tidak lulus', 0)
)
insert into pmb_private.rpl_skala_nilai(huruf,bobot,kategori,min_nilai,aktif)
select huruf,bobot,kategori,min_nilai,true from skala
on conflict (huruf) do update set
  kategori=coalesce(rpl_skala_nilai.kategori,excluded.kategori),
  min_nilai=coalesce(rpl_skala_nilai.min_nilai,excluded.min_nilai);

create function public.rpl_daftar_skala_lengkap()
returns table(huruf text,bobot numeric,aktif boolean,kategori text,min_nilai numeric)
language sql stable security definer set search_path='' as $$
  select s.huruf,s.bobot,s.aktif,k.kategori,k.min_nilai
  from public.rpl_daftar_skala_nilai() s
  join pmb_private.rpl_skala_nilai k on k.huruf=s.huruf
  order by k.min_nilai desc nulls last,s.bobot desc,s.huruf;
$$;

create function public.rpl_simpan_skala_lengkap(
  p_huruf text,p_bobot numeric,p_kategori text,p_min_nilai numeric
) returns void language plpgsql security definer set search_path='' as $$
begin
  if p_min_nilai is null or p_min_nilai not between 0 and 100
    or length(btrim(coalesce(p_kategori,''))) not between 1 and 60 then
    raise exception 'Isi kategori dan nilai minimum 0–100.';
  end if;
  perform public.rpl_simpan_skala_nilai(p_huruf,p_bobot,true);
  update pmb_private.rpl_skala_nilai
    set kategori=btrim(p_kategori),min_nilai=p_min_nilai where huruf=p_huruf;
end $$;

revoke all on function public.rpl_daftar_skala_lengkap() from public,anon;
revoke all on function public.rpl_simpan_skala_lengkap(text,numeric,text,numeric) from public,anon;
grant execute on function public.rpl_daftar_skala_lengkap() to authenticated;
grant execute on function public.rpl_simpan_skala_lengkap(text,numeric,text,numeric) to authenticated;
