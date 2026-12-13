-- =====================================================================
-- Multi-tenant: um único banco atende vários negócios (barbearias,
-- manicures, salões...). Cada negócio é uma linha em `businesses`.
-- Os dados de teste anteriores são descartados (autorizado pelo dono).
-- =====================================================================

create extension if not exists btree_gist with schema extensions;
create schema if not exists private;

-- ---------- 1. Descartar dados de teste ----------
delete from public.appointments;
delete from public.blocked_slots;
delete from public.barber_schedules;
delete from public.services;
delete from public.clients;
delete from public.barbers;

-- ---------- 2. Remover políticas e função antigas ----------
drop policy if exists "barbers_public_read" on public.barbers;
drop policy if exists "barbers_barber_manage" on public.barbers;
drop policy if exists "clients_self_read" on public.clients;
drop policy if exists "clients_self_insert" on public.clients;
drop policy if exists "clients_self_update" on public.clients;
drop policy if exists "services_public_read" on public.services;
drop policy if exists "services_barber_manage" on public.services;
drop policy if exists "schedules_public_read" on public.barber_schedules;
drop policy if exists "schedules_barber_manage" on public.barber_schedules;
drop policy if exists "blocked_public_read" on public.blocked_slots;
drop policy if exists "blocked_barber_manage" on public.blocked_slots;
drop policy if exists "appointments_client_read" on public.appointments;
drop policy if exists "appointments_client_insert" on public.appointments;
drop policy if exists "appointments_client_update" on public.appointments;
drop policy if exists "appointments_barber_delete" on public.appointments;
drop policy if exists "avatars_auth_insert" on storage.objects;
drop policy if exists "avatars_auth_update" on storage.objects;
drop policy if exists "avatars_auth_delete" on storage.objects;
drop function if exists public.is_barber();

-- ---------- 3. Negócios ----------
create table public.businesses (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 2 and 60),
  name text not null,
  category text not null default 'barbearia'
    check (category in ('barbearia', 'manicure', 'salao', 'estetica', 'sobrancelha', 'outro')),
  tagline text,
  description text,
  logo_url text,
  background_url text,
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  primary_color text not null default '#2d7a3a' check (primary_color ~ '^#[0-9a-fA-F]{6}$'),
  accent_color text not null default '#3ea84e' check (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  staff_label text not null default 'Profissional',
  staff_label_plural text not null default 'Profissionais',
  address text,
  neighborhood text,
  city text not null default 'Brusque',
  phone text,
  whatsapp text,
  instagram text,
  maps_url text,
  google_place_id text unique,
  status text not null default 'demo' check (status in ('demo', 'active', 'inactive')),
  demo_expires_at timestamptz,
  custom_domain text unique,
  created_at timestamptz not null default now()
);

-- ---------- 4. Equipe com acesso ao painel (e-mail fica fora da leitura pública) ----------
create table public.business_staff (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  email text not null check (email = lower(email)),
  role text not null default 'staff' check (role in ('owner', 'staff')),
  created_at timestamptz not null default now(),
  unique (business_id, email)
);
create index business_staff_email_idx on public.business_staff (email);

-- ---------- 5. Profissionais pertencem a um negócio ----------
alter table public.barbers drop constraint if exists barbers_email_key;
alter table public.barbers drop constraint if exists barbers_slug_key;
alter table public.barbers drop column email;
alter table public.barbers add column business_id uuid not null references public.businesses(id) on delete cascade;
alter table public.barbers add column staff_id uuid references public.business_staff(id) on delete set null;
alter table public.barbers add constraint barbers_business_slug_key unique (business_id, slug);
create index barbers_business_idx on public.barbers (business_id);

-- ---------- 6. Impedir dois agendamentos no mesmo horário ----------
alter table public.appointments
  add constraint appointments_no_overlap
  exclude using gist (
    barber_id with =,
    tsrange(date + start_time, date + end_time) with &&
  ) where (status = 'active');
alter table public.appointments
  add constraint appointments_time_order check (end_time > start_time);
create index appointments_service_idx on public.appointments (service_id);

-- ---------- 7. Funções auxiliares (schema privado, fora da API) ----------
create or replace function private.my_business_ids()
returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select s.business_id from public.business_staff s
  where s.email = lower((select auth.jwt()) ->> 'email');
$$;

create or replace function private.is_staff_of(p_business uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.business_staff s
    where s.business_id = p_business
      and s.email = lower((select auth.jwt()) ->> 'email')
  );
$$;

create or replace function private.is_staff_of_barber(p_barber uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.barbers b
    join public.business_staff s on s.business_id = b.business_id
    where b.id = p_barber
      and s.email = lower((select auth.jwt()) ->> 'email')
  );
$$;

create or replace function private.barber_accepts_bookings(p_barber uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.barbers b
    join public.businesses biz on biz.id = b.business_id
    where b.id = p_barber and biz.status = 'active'
  );
$$;

grant usage on schema private to anon, authenticated;
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to anon, authenticated;

-- ---------- 8. Horários ocupados (sem dados pessoais), para o cliente ver a disponibilidade ----------
create or replace function public.get_busy_ranges(p_barber uuid, p_date date)
returns table (start_time time, end_time time)
language sql stable security definer set search_path = ''
as $$
  select a.start_time, a.end_time from public.appointments a
  where a.barber_id = p_barber and a.date = p_date and a.status = 'active';
$$;
revoke all on function public.get_busy_ranges(uuid, date) from public;
grant execute on function public.get_busy_ranges(uuid, date) to anon, authenticated;

-- Contexto do usuário logado: de quais negócios ele faz parte
create or replace function public.my_staff_memberships()
returns table (business_id uuid, business_slug text, role text, barber_id uuid)
language sql stable security definer set search_path = ''
as $$
  select s.business_id, biz.slug, s.role,
         (select b.id from public.barbers b where b.staff_id = s.id limit 1)
  from public.business_staff s
  join public.businesses biz on biz.id = s.business_id
  where s.email = lower((select auth.jwt()) ->> 'email');
$$;
revoke all on function public.my_staff_memberships() from public, anon;
grant execute on function public.my_staff_memberships() to authenticated;

-- ---------- 9. RLS ----------
alter table public.businesses enable row level security;
alter table public.business_staff enable row level security;

create policy businesses_public_read on public.businesses
  for select using (status <> 'inactive' or (select private.is_staff_of(id)));
create policy businesses_owner_update on public.businesses
  for update using ((select private.is_staff_of(id))) with check ((select private.is_staff_of(id)));

create policy staff_self_read on public.business_staff
  for select to authenticated
  using (email = lower((select auth.jwt()) ->> 'email') or (select private.is_staff_of(business_id)));

create policy barbers_public_read on public.barbers for select using (true);
create policy barbers_staff_insert on public.barbers for insert
  with check ((select private.is_staff_of(business_id)));
create policy barbers_staff_update on public.barbers for update
  using ((select private.is_staff_of(business_id))) with check ((select private.is_staff_of(business_id)));
create policy barbers_staff_delete on public.barbers for delete
  using ((select private.is_staff_of(business_id)));

create policy services_public_read on public.services for select
  using (active or (select private.is_staff_of_barber(barber_id)));
create policy services_staff_write on public.services for all
  using ((select private.is_staff_of_barber(barber_id)))
  with check ((select private.is_staff_of_barber(barber_id)));

create policy schedules_public_read on public.barber_schedules for select using (true);
create policy schedules_staff_write on public.barber_schedules for all
  using ((select private.is_staff_of_barber(barber_id)))
  with check ((select private.is_staff_of_barber(barber_id)));

create policy blocked_public_read on public.blocked_slots for select using (true);
create policy blocked_staff_write on public.blocked_slots for all
  using ((select private.is_staff_of_barber(barber_id)))
  with check ((select private.is_staff_of_barber(barber_id)));

create policy appointments_read on public.appointments for select
  using (client_id = (select auth.uid()) or (select private.is_staff_of_barber(barber_id)));
create policy appointments_client_insert on public.appointments for insert to authenticated
  with check (
    client_id = (select auth.uid())
    and created_by = 'client'
    and status = 'active'
    and (select private.barber_accepts_bookings(barber_id))
    and exists (select 1 from public.services s where s.id = service_id and s.barber_id = appointments.barber_id and s.active)
  );
create policy appointments_staff_insert on public.appointments for insert to authenticated
  with check ((select private.is_staff_of_barber(barber_id)));
create policy appointments_update on public.appointments for update to authenticated
  using (client_id = (select auth.uid()) or (select private.is_staff_of_barber(barber_id)))
  with check (client_id = (select auth.uid()) or (select private.is_staff_of_barber(barber_id)));
create policy appointments_staff_delete on public.appointments for delete to authenticated
  using ((select private.is_staff_of_barber(barber_id)));

create policy clients_read on public.clients for select to authenticated
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.appointments a
      where a.client_id = clients.id and (select private.is_staff_of_barber(a.barber_id))
    )
  );
create policy clients_self_insert on public.clients for insert to authenticated
  with check (id = (select auth.uid()));
create policy clients_self_update on public.clients for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- ---------- 10. Storage: só a equipe do negócio altera as fotos dos seus profissionais ----------
-- Caminho dos arquivos: <barber_id>/<arquivo>
create policy avatars_staff_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (select private.is_staff_of_barber(((storage.foldername(name))[1])::uuid)));
create policy avatars_staff_update on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (select private.is_staff_of_barber(((storage.foldername(name))[1])::uuid)));
create policy avatars_staff_delete on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (select private.is_staff_of_barber(((storage.foldername(name))[1])::uuid)));
