-- No historical messages are enqueued. Channel and switches are managed by Admin.
create table public.pengaturan_telegram_pmb (
 id integer primary key check(id=1), aktif boolean not null default false,
 akun boolean not null default true, registrasi boolean not null default true, rekap boolean not null default true,
 jam time(0) not null default '17:00' check(extract(second from jam)=0),
 channel text not null default '-1001868886976' check(channel ~ '^[-]100[0-9]{5,18}$')
);
insert into public.pengaturan_telegram_pmb(id) values(1);
alter table public.pengaturan_telegram_pmb enable row level security;
revoke all on public.pengaturan_telegram_pmb from public,anon,authenticated;
grant select,update(aktif,akun,registrasi,rekap,jam,channel) on public.pengaturan_telegram_pmb to authenticated;
grant select on public.pengaturan_telegram_pmb to service_role;
create policy telegram_admin on public.pengaturan_telegram_pmb to authenticated
 using(public.admin_pmb() and public.sesi_petugas_aman_pmb()) with check(public.admin_pmb() and public.sesi_petugas_aman_pmb());

create table public.antrean_telegram_pmb (
 kunci text primary key, jenis text not null check(jenis in ('akun','registrasi','rekap')),
 data jsonb not null, dibuat timestamptz not null default now(), coba_pada timestamptz not null default now(),
 status text not null default 'menunggu' check(status in ('menunggu','mengirim','terkirim','tidak_pasti','gagal','dibatalkan')),
 percobaan integer not null default 0, catatan text, pesan_id bigint
);
alter table public.antrean_telegram_pmb enable row level security;
revoke all on public.antrean_telegram_pmb from public,anon,authenticated;
grant select,update on public.antrean_telegram_pmb to service_role;
create index telegram_siap on public.antrean_telegram_pmb(coba_pada) where status='menunggu';

-- Attribute accounts to the published configuration at creation, including older accounts.
create function pmb_private.telegram_tahun(t timestamptz) returns integer language sql stable set search_path='' as $$
 select k.tahun_akademik_mulai from public.konfigurasi_pmb k where k.terbit_pada<=t
 order by k.terbit_pada desc,k.id limit 1
$$;

-- Same initial installments as registrasiTerverifikasi; exclude pending financing.
create view pmb_private.telegram_peserta as
 select p.*,k.tahun_akademik_mulai tahun,ps.nama prodi,ps.jenjang,
 coalesce(a.jalur_masuk,b.jalur,'non_rpl') jalur,coalesce(b.kelas,'reguler') kelas,
 coalesce(p.rincian_biaya->>'kelompok',b.kelompok,'')='kip' kip,
 n.diaktivasi_pada, n.status_nim,
 case when p.status='diterima' and p.hasil_pembiayaan is distinct from 'menunggu'
 and not coalesce(t.tunggak,false) and (p.hasil_pembiayaan='lolos' or t.memenuhi)
 then greatest(t.lunas,p.diterima_pada) end lunas,
 coalesce(t.nominal,0) nominal
 from public.pendaftaran p join public.konfigurasi_pmb k on k.id=p.konfigurasi_id
 join public.program_studi ps on ps.kode=p.kode_prodi
 left join public.paket_biaya_pmb b on b.id=p.paket_biaya_id
 left join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id
 left join public.penerbitan_nim_pmb n on n.pendaftaran_id=p.id
 left join lateral (select bool_or(t.nominal>0 and t.status<>'lunas') tunggak,
 bool_or((t.jenis='kuliah_pertama' and (t.nominal>0 or (t.status='lunas' and coalesce(p.rincian_biaya->'individual','null') not in ('null','false'))))
 or (t.jenis='ipi' and t.nominal>0 and t.nominal::numeric=(p.rincian_biaya->>'tagihan_pertama')::numeric)) memenuhi,
 max(t.divalidasi_pada) lunas,sum(coalesce(v.nominal_dikonfirmasi,greatest(0,t.nominal-t.kredit_pengalihan))) filter(where t.status='lunas') nominal
 from public.tagihan t left join lateral (select nominal_dikonfirmasi from public.riwayat_verifikasi_pembayaran_pmb v
 where v.tagihan_id=t.id and v.status_sesudah='lunas' order by dicatat_pada desc limit 1) v on true
 where t.pendaftaran_id=p.id and t.aktif and t.pembayar='calon' and (t.jenis='kuliah_pertama' or t.jenis='ipi' and t.urutan=1)) t on true;

create function pmb_private.telegram_rekap(ta integer,saat timestamptz) returns jsonb language sql stable set search_path='' as $$
 with awal as(select date_trunc('day',saat,'Asia/Jakarta') t),
 peserta as materialized(select * from pmb_private.telegram_peserta where tahun=ta and dikirim_pada<=saat),
 metrik as (
 select 'Akun baru' label,dibuat_pada waktu from public.pengguna where peran='calon' and pmb_private.telegram_tahun(dibuat_pada)=ta
 union all select 'Pendaftar',dikirim_pada from peserta union all select 'Diterima',diterima_pada from peserta
 union all select 'Registrasi lunas',lunas from peserta union all select 'NIM aktif',diaktivasi_pada from peserta
 where status_nim='berlaku' and mundur_pada is null and status<>'ditolak'
 ), angka as(select label,count(*) total,count(*) filter(where waktu>=(select t from awal)) hari from metrik where waktu<=saat group by label),
 prodi as(select ps.kode,ps.nama,ps.jenjang,count(p.id) aktif from public.program_studi ps left join peserta p on p.kode_prodi=ps.kode and p.status_nim='berlaku' and p.diaktivasi_pada<=saat and p.mundur_pada is null and p.status<>'ditolak'
 where exists(select 1 from public.pengaturan_prodi cfg join public.konfigurasi_pmb k on k.id=cfg.konfigurasi_id where cfg.kode_prodi=ps.kode and cfg.dibuka and k.tahun_akademik_mulai=ta) or p.id is not null group by ps.kode,ps.nama,ps.jenjang),
 antre as(select case when r.status in ('verifikasi_berkas','hasil_admisi','peninjauan','disetujui') then 'Admisi'
 when r.status in ('menunggu_pengelola','hasil_kaprodi') then 'Pengelola' when r.status='asesmen' then 'Kaprodi'
 when r.status in ('menunggu_berkas','revisi_berkas','menunggu_tanggapan') then 'Calon' end pihak
 from pmb_private.rpl_pengajuan r join peserta p on p.id=r.pendaftaran_id where p.mundur_pada is null)
 select jsonb_build_object('tahun',ta,'waktu',saat,'angka',(select jsonb_object_agg(label,jsonb_build_array(hari,total)) from angka),
 'target',(select sum(target) from pmb_private.target_pmb where tahun=ta),
 'prodi',(select jsonb_agg(to_jsonb(prodi) order by nama) from prodi),
 'rpl',(select jsonb_object_agg(pihak,n) from(select pihak,count(*) n from antre where pihak is not null group by pihak) x))
$$;

create function pmb_private.telegram_event() returns trigger language plpgsql security definer set search_path='' as $$
declare cfg public.pengaturan_telegram_pmb; d jsonb; key text; jenis text; p pmb_private.telegram_peserta; ta int; tanggal date; pid uuid;
begin
 select * into cfg from public.pengaturan_telegram_pmb where id=1;
 if not cfg.aktif then return null;end if;
 tanggal:=(now() at time zone 'Asia/Jakarta')::date;
 if tg_table_name='pengguna' then
  if not cfg.akun or new.peran<>'calon' then return null;end if;
  jenis:='akun';key:='akun/'||new.id;ta:=pmb_private.telegram_tahun(now());
  select jsonb_build_object('nama',new.nama,'wa',new.whatsapp,'hari',count(*) filter(where (dibuat_pada at time zone 'Asia/Jakarta')::date=tanggal),'total',count(*)) into d
  from public.pengguna where peran='calon' and pmb_private.telegram_tahun(dibuat_pada)=ta;
 else
  if not cfg.registrasi then return null;end if;
  if tg_table_name='pendaftaran' then
   if tg_op='UPDATE' and old.status is not distinct from new.status and old.hasil_pembiayaan is not distinct from new.hasil_pembiayaan then return null;end if;
   pid:=new.id;
  else
   if tg_op='UPDATE' and old.status='lunas' and old.aktif then return null;end if;
   pid:=new.pendaftaran_id;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('telegram-registrasi/'||pid::text,0));
  select * into p from pmb_private.telegram_peserta where id=pid;
  if p.lunas is null then return null;end if;
  jenis:='registrasi';key:='registrasi/'||pid;ta:=p.tahun;
  select jsonb_build_object('nama',p.nama,'wa',p.telepon,'nomor',p.nomor,'id',pid,'prodi',p.jenjang||' '||p.prodi,'jalur',p.jalur,'kelas',p.kelas,'kip',p.kip,'nominal',p.nominal,
  'hari',count(*) filter(where (lunas at time zone 'Asia/Jakarta')::date=tanggal),'total',count(*)) into d
  from pmb_private.telegram_peserta where tahun=ta and lunas is not null;
 end if;
 insert into public.antrean_telegram_pmb(kunci,jenis,data) values(key,jenis,d||jsonb_build_object('tahun',ta,'waktu',now(),'channel',cfg.channel)) on conflict do nothing;
 return null;
exception when others then raise warning 'Telegram PMB: gagal mencatat event (%)',sqlstate;return null;
end $$;
create trigger tg_akun_pmb after insert on public.pengguna for each row execute function pmb_private.telegram_event();
create constraint trigger tg_registrasi_tagihan after insert or update on public.tagihan deferrable initially deferred for each row
 when (new.aktif and new.status='lunas' and new.jenis in ('kuliah_pertama','ipi')) execute function pmb_private.telegram_event();
create constraint trigger tg_registrasi_diterima after insert or update on public.pendaftaran deferrable initially deferred for each row
 when (new.status='diterima') execute function pmb_private.telegram_event();

create function public.klaim_telegram_pmb() returns setof public.antrean_telegram_pmb language sql security definer set search_path='' as $$
 update public.antrean_telegram_pmb set status='mengirim',percobaan=percobaan+1,coba_pada=now()+interval '3 minutes'
 where kunci=(select kunci from public.antrean_telegram_pmb where status='menunggu' and coba_pada<=now() order by dibuat,kunci for update skip locked limit 1)
 returning *
$$;
revoke all on function public.klaim_telegram_pmb() from public,anon,authenticated;
grant execute on function public.klaim_telegram_pmb() to service_role;
revoke all on function pmb_private.telegram_event(),pmb_private.telegram_rekap(integer,timestamptz),pmb_private.telegram_tahun(timestamptz) from public,anon,authenticated;

-- Uses the installed PMB scheduler and its private server credential.
create function pmb_private.jadwal_telegram_pmb() returns void language plpgsql security definer set search_path='' as $$
declare cfg public.pengaturan_telegram_pmb; lokal timestamp:=now() at time zone 'Asia/Jakarta'; ta int; url text; token text;
begin
 select * into cfg from public.pengaturan_telegram_pmb where id=1;
 update public.antrean_telegram_pmb set status='tidak_pasti',catatan='Pekerja terhenti sebelum konfirmasi' where status='mengirim' and coba_pada<now();
 if not cfg.aktif then return;end if;
 if cfg.rekap and to_char(lokal,'HH24:MI')=to_char(cfg.jam,'HH24:MI') then
  ta:=pmb_private.telegram_tahun(now());
  if ta is not null then insert into public.antrean_telegram_pmb(kunci,jenis,data)
  values('rekap/'||ta||'/'||lokal::date,'rekap',pmb_private.telegram_rekap(ta,now())||jsonb_build_object('channel',cfg.channel)) on conflict do nothing;end if;
 end if;
 if not exists(select from public.antrean_telegram_pmb where status='menunggu' and coba_pada<=now()) then return;end if;
 select replace(decrypted_secret,'/api/internal/drive','/api/internal/telegram') into url from vault.decrypted_secrets where name='pmb_drive_worker_url';
 select decrypted_secret into token from vault.decrypted_secrets where name='pmb_drive_worker_token';
 if url like 'https://%/api/internal/telegram' and token is not null then
 perform net.http_post(url=>url,headers=>jsonb_build_object('Authorization','Bearer '||token),body=>'{}'::jsonb,timeout_milliseconds=>10000);
 end if;
end $$;
revoke all on function pmb_private.jadwal_telegram_pmb() from public,anon,authenticated;
select cron.schedule('pmb-telegram','* * * * *','select pmb_private.jadwal_telegram_pmb()');
