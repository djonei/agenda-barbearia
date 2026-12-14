-- Gestão de clientes da plataforma (/clientes): contato do dono, pagamentos e renovação.
--
-- Tudo aqui é só do administrador da plataforma. Os dados ficam fora de
-- public.businesses porque aquela tabela é de leitura pública (o site do
-- negócio lê dela). As alterações passam por funções que conferem
-- private.is_platform_admin(); como rodam com o dono das tabelas, também podem
-- mudar status, plano e domínio, que o trigger protect_business_columns bloqueia
-- para quem acessa pelo painel do negócio.

-- ---------- Contato e anotações do cliente ----------
create table if not exists public.business_accounts (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  owner_name  text check (char_length(owner_name) <= 120),
  owner_phone text check (char_length(owner_phone) <= 30),
  notes       text check (char_length(notes) <= 4000),
  updated_at  timestamptz not null default now()
);
alter table public.business_accounts enable row level security;
drop policy if exists business_accounts_admin on public.business_accounts;
create policy business_accounts_admin on public.business_accounts
  for select to authenticated using ((select private.is_platform_admin()));
revoke all on public.business_accounts from anon, authenticated;
grant select on public.business_accounts to authenticated;

-- ---------- Pagamentos (cada um cobre um período, normalmente 1 ano) ----------
create table if not exists public.payments (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses(id) on delete cascade,
  paid_on      date not null,
  amount       numeric(10,2) not null check (amount >= 0),
  period_start date not null,
  period_end   date not null,
  kind         text not null check (kind in ('primeiro_ano', 'renovacao')),
  method       text not null check (method in ('pix', 'boleto', 'cartao', 'dinheiro', 'transferencia', 'outro')),
  notes        text check (char_length(notes) <= 1000),
  created_at   timestamptz not null default now(),
  created_by   uuid default auth.uid(),
  check (period_end > period_start)
);
create index if not exists payments_business_idx on public.payments (business_id, period_end desc);
alter table public.payments enable row level security;
drop policy if exists payments_admin on public.payments;
create policy payments_admin on public.payments
  for select to authenticated using ((select private.is_platform_admin()));
revoke all on public.payments from anon, authenticated;
grant select on public.payments to authenticated;

-- /clientes é página da plataforma
alter table public.businesses drop constraint if exists businesses_slug_reserved;
alter table public.businesses add constraint businesses_slug_reserved
  check (slug not in ('prospeccao', 'auth', 'api', 'admin', 'logos', 'login', 'quem-faz', 'clientes'));

-- ---------- Leitura: um registro por negócio com tudo que a tela precisa ----------
create or replace function public.admin_clientes()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v jsonb;
begin
  if not private.is_platform_admin() then
    raise exception 'acesso_negado' using errcode = '42501';
  end if;

  select coalesce(jsonb_agg(x order by x->>'name'), '[]'::jsonb) into v
  from (
    select jsonb_build_object(
      'id', b.id,
      'slug', b.slug,
      'name', b.name,
      'category', b.category,
      'status', b.status,
      'staff_limit', b.staff_limit,
      'custom_domain', b.custom_domain,
      'whatsapp', b.whatsapp,
      'phone', b.phone,
      'created_at', b.created_at,
      'demo_expires_at', b.demo_expires_at,
      'owner_name', a.owner_name,
      'owner_phone', a.owner_phone,
      'notes', a.notes,
      'profissionais_ativos', (select count(*) from public.barbers r where r.business_id = b.id and r.active),
      'equipe', (select coalesce(jsonb_agg(jsonb_build_object('email', s.email, 'role', s.role) order by s.role desc, s.email), '[]'::jsonb)
                 from public.business_staff s where s.business_id = b.id),
      'agendamentos_30d', (select count(*) from public.appointments ap join public.barbers r on r.id = ap.barber_id
                           where r.business_id = b.id and ap.created_at > now() - interval '30 days'),
      'agendamentos_futuros', (select count(*) from public.appointments ap join public.barbers r on r.id = ap.barber_id
                               where r.business_id = b.id and ap.status = 'active'
                                 and ap.date >= (now() at time zone 'America/Sao_Paulo')::date),
      'visitas_30d', (select count(*) from public.page_views pv where pv.business_id = b.id and pv.created_at > now() - interval '30 days'),
      'pagamentos', (select coalesce(jsonb_agg(jsonb_build_object(
                        'id', p.id, 'paid_on', p.paid_on, 'amount', p.amount, 'period_start', p.period_start,
                        'period_end', p.period_end, 'kind', p.kind, 'method', p.method, 'notes', p.notes)
                        order by p.period_end desc), '[]'::jsonb)
                     from public.payments p where p.business_id = b.id)
    ) as x
    from public.businesses b
    left join public.business_accounts a on a.business_id = b.id
  ) t;

  return v;
end;
$$;
revoke all on function public.admin_clientes() from public;
grant execute on function public.admin_clientes() to authenticated;

-- ---------- Escrita: dados do cliente ----------
create or replace function public.admin_salvar_cliente(
  p_business uuid,
  p_status text,
  p_staff_limit int,
  p_custom_domain text,
  p_owner_name text,
  p_owner_phone text,
  p_notes text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old text;
begin
  if not private.is_platform_admin() then
    raise exception 'acesso_negado' using errcode = '42501';
  end if;
  if p_status not in ('demo', 'active', 'inactive') then
    raise exception 'status_invalido';
  end if;

  select status into v_old from public.businesses where id = p_business;
  if v_old is null then
    raise exception 'negocio_inexistente';
  end if;

  update public.businesses set
    status = p_status,
    staff_limit = p_staff_limit,
    custom_domain = nullif(lower(btrim(coalesce(p_custom_domain, ''))), ''),
    -- Deixou de ser demonstração: o prazo de expiração não vale mais
    demo_expires_at = case when p_status = 'demo' then demo_expires_at else null end
  where id = p_business;

  insert into public.business_accounts (business_id, owner_name, owner_phone, notes, updated_at)
  values (p_business, nullif(btrim(coalesce(p_owner_name, '')), ''), nullif(btrim(coalesce(p_owner_phone, '')), ''),
          nullif(btrim(coalesce(p_notes, '')), ''), now())
  on conflict (business_id) do update set
    owner_name = excluded.owner_name,
    owner_phone = excluded.owner_phone,
    notes = excluded.notes,
    updated_at = now();
end;
$$;
revoke all on function public.admin_salvar_cliente(uuid, text, int, text, text, text, text) from public;
grant execute on function public.admin_salvar_cliente(uuid, text, int, text, text, text, text) to authenticated;

-- ---------- Escrita: pagamentos ----------
create or replace function public.admin_registrar_pagamento(
  p_business uuid,
  p_paid_on date,
  p_amount numeric,
  p_period_start date,
  p_period_end date,
  p_method text,
  p_notes text,
  p_ativar boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_kind text;
begin
  if not private.is_platform_admin() then
    raise exception 'acesso_negado' using errcode = '42501';
  end if;
  if not exists (select 1 from public.businesses where id = p_business) then
    raise exception 'negocio_inexistente';
  end if;

  v_kind := case when exists (select 1 from public.payments where business_id = p_business)
                 then 'renovacao' else 'primeiro_ano' end;

  insert into public.payments (business_id, paid_on, amount, period_start, period_end, kind, method, notes)
  values (p_business, p_paid_on, p_amount, p_period_start, p_period_end, v_kind, p_method,
          nullif(btrim(coalesce(p_notes, '')), ''))
  returning id into v_id;

  if p_ativar then
    update public.businesses set status = 'active', demo_expires_at = null where id = p_business;
  end if;

  return v_id;
end;
$$;
revoke all on function public.admin_registrar_pagamento(uuid, date, numeric, date, date, text, text, boolean) from public;
grant execute on function public.admin_registrar_pagamento(uuid, date, numeric, date, date, text, text, boolean) to authenticated;

create or replace function public.admin_excluir_pagamento(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'acesso_negado' using errcode = '42501';
  end if;
  delete from public.payments where id = p_id;
end;
$$;
revoke all on function public.admin_excluir_pagamento(uuid) from public;
grant execute on function public.admin_excluir_pagamento(uuid) to authenticated;
