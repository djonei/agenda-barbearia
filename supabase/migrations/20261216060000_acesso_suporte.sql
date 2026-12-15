-- Acesso de suporte: o administrador da plataforma (private.platform_admins) entra no painel de
-- qualquer negócio com os mesmos poderes do dono, para manutenção e para ver o que o cliente vê.
--
-- Todas as políticas e funções de permissão passam por estas funções; basta incluir o administrador nelas.
-- Ele não vira registro em business_staff: não aparece na equipe, não conta no limite de profissionais
-- e não recebe os avisos push dos negócios. Campos de plano continuam protegidos pelo painel
-- (protect_business_columns), como para qualquer dono.

create or replace function private.is_owner_of(p_business uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_platform_admin() or exists (
    select 1 from public.business_staff s
    where s.business_id = p_business and s.role = 'owner'
      and s.email = lower((select auth.jwt()) ->> 'email')
  );
$$;

create or replace function private.is_staff_of(p_business uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_platform_admin() or exists (
    select 1 from public.business_staff s
    where s.business_id = p_business
      and s.email = lower((select auth.jwt()) ->> 'email')
  );
$$;

create or replace function private.is_staff_of_barber(p_barber uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_platform_admin() or exists (
    select 1 from public.barbers b
    join public.business_staff s on s.business_id = b.business_id
    where b.id = p_barber
      and s.email = lower((select auth.jwt()) ->> 'email')
  );
$$;

create or replace function private.my_business_ids()
returns setof uuid language sql stable security definer set search_path = '' as $$
  select s.business_id from public.business_staff s
  where s.email = lower((select auth.jwt()) ->> 'email')
  union
  select b.id from public.businesses b where private.is_platform_admin();
$$;

create or replace function private.pode_editar_profissional(p_barber uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_platform_admin()
      or private.is_my_barber(p_barber)
      or exists (
        select 1 from public.barbers b
        join public.business_staff s on s.business_id = b.business_id
        where b.id = p_barber and s.role = 'owner'
          and s.email = lower((select auth.jwt()) ->> 'email')
      );
$$;

create or replace function private.pode_gerenciar_agenda(p_barber uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_platform_admin()
      or private.is_my_barber(p_barber)
      or exists (
        select 1 from public.barbers b
        join public.business_staff s on s.business_id = b.business_id
        where b.id = p_barber
          and (s.role = 'owner' or s.agenda_access = 'gerenciar_equipe')
          and s.email = lower((select auth.jwt()) ->> 'email')
      );
$$;

-- Vínculos: os de verdade primeiro; para o administrador, todos os outros negócios como dono, marcados "suporte"
drop function if exists public.my_staff_memberships();
create function public.my_staff_memberships()
returns table(business_id uuid, business_slug text, role text, barber_id uuid, agenda_access text, suporte boolean)
language sql stable security definer set search_path = '' as $$
  select business_id, business_slug, role, barber_id, agenda_access, suporte from (
    select s.business_id, biz.slug as business_slug, s.role,
           (select b.id from public.barbers b where b.staff_id = s.id limit 1) as barber_id,
           s.agenda_access, false as suporte, biz.created_at
    from public.business_staff s
    join public.businesses biz on biz.id = s.business_id
    where s.email = lower((select auth.jwt()) ->> 'email')
    union all
    select biz.id, biz.slug, 'owner', null, 'gerenciar_equipe', true, biz.created_at
    from public.businesses biz
    where private.is_platform_admin()
      and not exists (
        select 1 from public.business_staff s
        where s.business_id = biz.id and s.email = lower((select auth.jwt()) ->> 'email')
      )
  ) x
  order by suporte, created_at;
$$;

revoke all on function public.my_staff_memberships() from public, anon;
grant execute on function public.my_staff_memberships() to authenticated;
