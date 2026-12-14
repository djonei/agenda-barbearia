-- Painel de prospecção: fases do funil, retornos, histórico e acesso só do dono da plataforma.

-- Administradores da plataforma (não confundir com donos de negócio)
create table if not exists private.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create or replace function private.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.platform_admins where user_id = (select auth.uid()))
$$;
revoke all on function private.is_platform_admin() from public;
grant execute on function private.is_platform_admin() to authenticated;

-- Fases: a reunião é opcional, qualquer fase pode ser escolhida diretamente
alter table public.prospects drop constraint if exists prospects_status_check;
update public.prospects
set status = case status when 'contatado' then 'mensagem_enviada' when 'fechado' then 'cliente' when 'descartado' then 'perdido' end
where status in ('contatado', 'fechado', 'descartado');
alter table public.prospects add constraint prospects_status_check check (status in
  ('novo', 'demo_criada', 'mensagem_enviada', 'respondeu', 'reuniao', 'negociando', 'cliente', 'perdido'));

alter table public.prospects
  add column if not exists next_action_at date,
  add column if not exists lost_reason text,
  add column if not exists plan_staff smallint check (plan_staff in (1, 2, 5, 10)),
  add column if not exists status_changed_at timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();

create index if not exists prospects_status_idx on public.prospects (status);
create index if not exists prospects_next_action_idx on public.prospects (next_action_at) where next_action_at is not null;

-- Histórico (gerado pelo gatilho abaixo)
create table if not exists public.prospect_events (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid not null references public.prospects(id) on delete cascade,
  kind text not null check (kind in ('status', 'contato')),
  from_status text,
  to_status text,
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index if not exists prospect_events_prospect_idx on public.prospect_events (prospect_id, created_at desc);
alter table public.prospect_events enable row level security;

create or replace function private.prospect_track()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at := now();
  if new.status is distinct from old.status then
    new.status_changed_at := now();
    if new.status in ('mensagem_enviada', 'respondeu', 'reuniao', 'negociando', 'cliente') then
      new.contacted_at := now();
    end if;
    insert into public.prospect_events (prospect_id, kind, from_status, to_status)
    values (new.id, 'status', old.status, new.status);
  elsif new.contacted_at is distinct from old.contacted_at and new.contacted_at is not null then
    insert into public.prospect_events (prospect_id, kind, to_status) values (new.id, 'contato', new.status);
  end if;
  return new;
end;
$$;

drop trigger if exists prospect_track on public.prospects;
create trigger prospect_track before update on public.prospects
  for each row execute function private.prospect_track();

-- Acesso: só administradores da plataforma, e só leitura/edição (sem criar ou apagar pela tela)
grant select, update on public.prospects to authenticated;
grant select on public.prospect_events to authenticated;

drop policy if exists prospects_admin_select on public.prospects;
create policy prospects_admin_select on public.prospects for select to authenticated
  using ((select private.is_platform_admin()));
drop policy if exists prospects_admin_update on public.prospects;
create policy prospects_admin_update on public.prospects for update to authenticated
  using ((select private.is_platform_admin())) with check ((select private.is_platform_admin()));
drop policy if exists prospect_events_admin_select on public.prospect_events;
create policy prospect_events_admin_select on public.prospect_events for select to authenticated
  using ((select private.is_platform_admin()));

-- Caminhos do site que não podem virar endereço de negócio
alter table public.businesses drop constraint if exists businesses_slug_reserved;
alter table public.businesses add constraint businesses_slug_reserved
  check (slug not in ('prospeccao', 'auth', 'api', 'admin', 'logos', 'login'));
