-- PMB UTDI: struktur awal. Jalankan pada proyek pengembangan sebelum produksi.
create extension if not exists pgcrypto;

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  role text not null default 'applicant' check (role in ('applicant', 'admission', 'admin')),
  created_at timestamptz not null default now()
);

create function public.create_applicant_profile()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(user_id, full_name, role)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), 'applicant');
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users for each row execute function public.create_applicant_profile();

create table public.config_versions (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  published_at timestamptz,
  published_by uuid references public.profiles(user_id),
  created_at timestamptz not null default now(),
  check ((status = 'draft' and published_at is null) or (status in ('published', 'archived') and published_at is not null))
);

create table public.programs (
  id text primary key,
  name text not null,
  degree text not null check (degree in ('D3', 'D4', 'S1', 'S2', 'S3')),
  description text not null default '',
  visible boolean not null default true
);

create table public.pathways (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('selection', 'rpl', 'employee', 'partnership', 'scholarship', 'other')),
  description text not null default '',
  visible boolean not null default true
);

create table public.waves (
  id uuid primary key default gen_random_uuid(),
  config_version_id uuid not null references public.config_versions(id),
  name text not null,
  starts_on date not null,
  ends_on date not null,
  visible boolean not null default true,
  check (starts_on <= ends_on)
);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  config_version_id uuid not null references public.config_versions(id),
  program_id text not null references public.programs(id),
  pathway_id text not null references public.pathways(id),
  wave_id uuid references public.waves(id),
  name text not null,
  learning_mode text not null check (learning_mode in ('offline', 'smart_learning', 'hybrid')),
  class_type text not null default 'regular' check (class_type in ('regular', 'employee')),
  rpl_variant text not null default 'none' check (rpl_variant in ('none', 'external', 'alumni')),
  funding_type text not null default 'self' check (funding_type in ('self', 'kipk', 'subsidy', 'partnership')),
  payment_mode text not null check (payment_mode in ('monthly', 'semester', 'full')),
  starts_on date not null,
  ends_on date not null,
  visible boolean not null default true,
  terms text not null default '',
  check (starts_on <= ends_on),
  unique nulls not distinct (config_version_id, program_id, pathway_id, wave_id,
    learning_mode, class_type, rpl_variant, funding_type, payment_mode)
);

create table public.offer_fee_components (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references public.offers(id) on delete cascade,
  code text not null,
  label text not null,
  amount_idr bigint not null check (amount_idr >= 0),
  charge_at text not null check (charge_at in ('registration', 'first_installment', 'later')),
  semester_multiplier numeric(6,2) not null default 1 check (semester_multiplier >= 0),
  sort_order integer not null default 0,
  unique (offer_id, code)
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.profiles(user_id),
  offer_id uuid not null references public.offers(id),
  application_number text unique,
  client_request_id uuid not null,
  full_name text not null,
  phone text not null,
  school_name text not null,
  status text not null default 'draft' check (status in ('draft', 'submitted', 'reviewing', 'revision', 'accepted', 'rejected')),
  price_snapshot jsonb,
  submitted_at timestamptz,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (applicant_id, client_request_id)
);

create table public.application_status_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id),
  from_status text,
  to_status text not null,
  actor_id uuid references public.profiles(user_id),
  note text not null default '',
  created_at timestamptz not null default now()
);

create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications(id),
  kind text not null check (kind in ('registration', 'first_installment')),
  amount_idr bigint not null check (amount_idr >= 0),
  due_at timestamptz not null,
  status text not null default 'unpaid' check (status in ('unpaid', 'pending', 'paid', 'expired', 'cancelled')),
  external_reference text unique,
  created_at timestamptz not null default now(),
  unique (application_id, kind)
);

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices(id),
  provider text not null,
  external_event_id text not null,
  verified boolean not null default false,
  payload jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  unique (provider, external_event_id)
);

create function public.is_pmb_staff()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where user_id = (select auth.uid()) and role in ('admission', 'admin')
  );
$$;

create function public.is_pmb_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles
    where user_id = (select auth.uid()) and role = 'admin'
  );
$$;

alter table public.profiles enable row level security;
alter table public.config_versions enable row level security;
alter table public.programs enable row level security;
alter table public.pathways enable row level security;
alter table public.waves enable row level security;
alter table public.offers enable row level security;
alter table public.offer_fee_components enable row level security;
alter table public.applications enable row level security;
alter table public.application_status_events enable row level security;
alter table public.invoices enable row level security;
alter table public.payment_events enable row level security;

create policy "own or staff profiles" on public.profiles for select to authenticated
using (user_id = (select auth.uid()) or public.is_pmb_staff());
create policy "published or admin versions" on public.config_versions for select to anon, authenticated
using (status = 'published' or public.is_pmb_admin());
create policy "public programs" on public.programs for select to anon, authenticated using (visible or public.is_pmb_admin());
create policy "public pathways" on public.pathways for select to anon, authenticated using (visible or public.is_pmb_admin());
create policy "published waves" on public.waves for select to anon, authenticated
using (exists (select 1 from public.config_versions v where v.id = config_version_id and v.status = 'published') or public.is_pmb_admin());
create policy "published offers" on public.offers for select to anon, authenticated
using (exists (select 1 from public.config_versions v where v.id = config_version_id and v.status = 'published') or public.is_pmb_admin());
create policy "published fees" on public.offer_fee_components for select to anon, authenticated
using (exists (select 1 from public.offers o join public.config_versions v on v.id = o.config_version_id where o.id = offer_id and v.status = 'published') or public.is_pmb_admin());
create policy "own or staff applications" on public.applications for select to authenticated
using (applicant_id = (select auth.uid()) or public.is_pmb_staff());
create policy "own or staff status events" on public.application_status_events for select to authenticated
using (exists (select 1 from public.applications a where a.id = application_id and (a.applicant_id = (select auth.uid()) or public.is_pmb_staff())));
create policy "own or staff invoices" on public.invoices for select to authenticated
using (exists (select 1 from public.applications a where a.id = application_id and (a.applicant_id = (select auth.uid()) or public.is_pmb_staff())));
create policy "staff payment events" on public.payment_events for select to authenticated
using (public.is_pmb_staff());

create function public.quote_pmb_offer(p_offer_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_offer public.offers%rowtype;
  v_registration bigint;
  v_first bigint;
  v_semester bigint;
  v_components jsonb;
begin
  select o.* into v_offer from public.offers o
  join public.config_versions v on v.id = o.config_version_id
  left join public.waves w on w.id = o.wave_id
  where o.id = p_offer_id and o.visible and v.status = 'published'
    and (now() at time zone 'Asia/Jakarta')::date between o.starts_on and o.ends_on
    and (w.id is null or (w.visible and w.config_version_id = o.config_version_id
      and (now() at time zone 'Asia/Jakarta')::date between w.starts_on and w.ends_on));
  if not found then return null; end if;

  select
    sum(amount_idr) filter (where charge_at = 'registration'),
    sum(amount_idr) filter (where charge_at = 'first_installment'),
    sum((amount_idr * semester_multiplier)::bigint) filter (where charge_at <> 'registration'),
    jsonb_agg(jsonb_build_object('code', code, 'label', label, 'amount_idr', amount_idr,
      'charge_at', charge_at, 'semester_multiplier', semester_multiplier) order by sort_order, label)
  into v_registration, v_first, v_semester, v_components
  from public.offer_fee_components where offer_id = p_offer_id;

  if v_registration is null or v_first is null or v_semester is null then return null; end if;
  return jsonb_build_object('offer_id', p_offer_id, 'config_version_id', v_offer.config_version_id,
    'registration_fee_idr', v_registration, 'first_installment_idr', v_first,
    'first_semester_idr', v_semester, 'components', v_components,
    'quoted_at', now());
end;
$$;

create function public.submit_pmb_application(
  p_offer_id uuid, p_full_name text, p_phone text, p_school_name text, p_request_id uuid,
  p_expected_config_version_id uuid, p_expected_registration_fee_idr bigint,
  p_expected_first_installment_idr bigint, p_expected_first_semester_idr bigint
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
  v_quote jsonb;
  v_now timestamptz := now();
begin
  if v_user is null then raise exception 'Masuk ke akun terlebih dahulu'; end if;
  if length(trim(coalesce(p_full_name, ''))) < 3 or length(trim(coalesce(p_phone, ''))) < 8
    or length(trim(coalesce(p_school_name, ''))) < 3 then
    raise exception 'Biodata belum lengkap';
  end if;
  select id into v_id from public.applications
    where applicant_id = v_user and client_request_id = p_request_id;
  if found then return v_id; end if;

  v_quote := public.quote_pmb_offer(p_offer_id);
  if v_quote is null then raise exception 'Penawaran tidak tersedia atau tarif belum lengkap'; end if;
  if (v_quote->>'config_version_id')::uuid is distinct from p_expected_config_version_id
    or (v_quote->>'registration_fee_idr')::bigint is distinct from p_expected_registration_fee_idr
    or (v_quote->>'first_installment_idr')::bigint is distinct from p_expected_first_installment_idr
    or (v_quote->>'first_semester_idr')::bigint is distinct from p_expected_first_semester_idr then
    raise exception 'Tarif berubah. Muat ulang rincian biaya sebelum mengirim.';
  end if;
  v_id := gen_random_uuid();
  insert into public.applications(id, applicant_id, offer_id, application_number,
    client_request_id, full_name, phone, school_name, status, price_snapshot, submitted_at)
  values (v_id, v_user, p_offer_id, 'UTDI-' || to_char(v_now at time zone 'Asia/Jakarta', 'YYYY') || '-' || upper(substr(replace(v_id::text, '-', ''), 1, 12)),
    p_request_id, trim(p_full_name), trim(p_phone), trim(p_school_name), 'submitted', v_quote, v_now);
  insert into public.application_status_events(application_id, from_status, to_status, actor_id)
  values (v_id, null, 'submitted', v_user);
  insert into public.invoices(application_id, kind, amount_idr, due_at)
  values (v_id, 'registration', (v_quote->>'registration_fee_idr')::bigint, v_now + interval '7 days');
  return v_id;
exception when unique_violation then
  select id into v_id from public.applications
    where applicant_id = v_user and client_request_id = p_request_id;
  if found then return v_id; end if;
  raise;
end;
$$;

create function public.accept_pmb_application(p_application_id uuid, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_app public.applications%rowtype;
  v_now timestamptz := now();
begin
  if not public.is_pmb_staff() then raise exception 'Tidak berwenang'; end if;
  select * into v_app from public.applications where id = p_application_id for update;
  if not found then raise exception 'Pendaftaran tidak ditemukan'; end if;
  if v_app.status = 'accepted' then return; end if;
  if v_app.status not in ('submitted', 'reviewing') then raise exception 'Status tidak dapat diterima'; end if;
  update public.applications set status = 'accepted', accepted_at = v_now, updated_at = v_now where id = p_application_id;
  insert into public.application_status_events(application_id, from_status, to_status, actor_id, note)
  values (p_application_id, v_app.status, 'accepted', (select auth.uid()), coalesce(p_note, ''));
  insert into public.invoices(application_id, kind, amount_idr, due_at)
  values (p_application_id, 'first_installment', (v_app.price_snapshot->>'first_installment_idr')::bigint,
    v_now + interval '30 days') on conflict (application_id, kind) do nothing;
end;
$$;

create function public.review_pmb_application(p_application_id uuid, p_next_status text, p_note text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_app public.applications%rowtype;
begin
  if not public.is_pmb_staff() then raise exception 'Tidak berwenang'; end if;
  if p_next_status not in ('reviewing', 'rejected') then raise exception 'Status tidak diizinkan'; end if;
  if p_next_status = 'rejected' and length(trim(coalesce(p_note, ''))) < 5 then
    raise exception 'Alasan penolakan wajib diisi';
  end if;
  select * into v_app from public.applications where id = p_application_id for update;
  if not found then raise exception 'Pendaftaran tidak ditemukan'; end if;
  if v_app.status not in ('submitted', 'reviewing') or v_app.status = p_next_status then
    raise exception 'Transisi status tidak diizinkan';
  end if;
  update public.applications set status = p_next_status, updated_at = now() where id = p_application_id;
  insert into public.application_status_events(application_id, from_status, to_status, actor_id, note)
  values (p_application_id, v_app.status, p_next_status, (select auth.uid()), coalesce(p_note, ''));
end;
$$;

revoke all on function public.submit_pmb_application(uuid, text, text, text, uuid, uuid, bigint, bigint, bigint) from public, anon;
grant execute on function public.submit_pmb_application(uuid, text, text, text, uuid, uuid, bigint, bigint, bigint) to authenticated;
revoke all on function public.accept_pmb_application(uuid, text) from public, anon;
grant execute on function public.accept_pmb_application(uuid, text) to authenticated;
revoke all on function public.review_pmb_application(uuid, text, text) from public, anon;
grant execute on function public.review_pmb_application(uuid, text, text) to authenticated;
grant execute on function public.quote_pmb_offer(uuid) to anon, authenticated;

-- Mutasi konfigurasi dan pembayaran belum dibuka ke klien. Pengiriman serta
-- penerimaan memakai fungsi transaksional yang memvalidasi identitas dan harga.
