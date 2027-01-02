create or replace function public.daftar_pengguna_pmb(p_cari text default '',p_halaman integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin aktif yang dapat mengelola pengguna'; end if;
 with akun as (
   select p.id,p.nama,a.email,p.peran,p.aktif,a.email_confirmed_at is not null as terkonfirmasi,
     array(select d.nomor from public.pendaftaran d where d.pengguna_id=p.id order by d.nomor desc) as nomor_daftar,
     case p.peran when 'admin' then 1 when 'operator' then 2 when 'pengelola_rpl' then 3
       when 'kaprodi' then 4 when 'calon' then 5 else 6 end as prioritas
   from public.pengguna p join auth.users a on a.id=p.id
 ), cocok as (
   select akun.* from akun cross join (select '%'||left(trim(coalesce(p_cari,'')),100)||'%' as pola) k
   where nama ilike pola or email ilike pola or exists(select 1 from unnest(nomor_daftar) n where n ilike pola)
 ), halaman as (
   select * from cocok order by prioritas,nama,id limit 30 offset greatest(coalesce(p_halaman,0),0)*30
 )
 select jsonb_build_object('total',(select count(*) from cocok),'pengguna',
   coalesce(jsonb_agg(to_jsonb(h)-'prioritas' order by prioritas,nama,id),'[]'::jsonb))
 into hasil from halaman h;
 return hasil;
end $$;
