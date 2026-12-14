-- Contagem própria de visitas (mesma ideia do contador da Lumi Concept).
--
-- Conta visitas às páginas da plataforma (business_id nulo) e aos sites de cada
-- negócio, inclusive as demonstrações. Nada identifica a pessoa: o visitante é
-- um UUID aleatório gerado no navegador, sem IP e sem e-mail.
--
-- A única porta de escrita é registrar_visita(), que valida os campos e
-- descarta as visitas internas: o administrador da plataforma e a equipe do
-- próprio negócio, quando estão logados. A função não impede contagem falsa
-- (qualquer um pode chamá-la); serve para acompanhar a prospecção, não para
-- auditoria.

create table if not exists public.page_views (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  business_id uuid references public.businesses(id) on delete cascade,
  visitor     uuid not null,
  path        text not null check (char_length(path) between 1 and 200),
  origin      text check (char_length(origin) <= 100),
  device      text not null check (device in ('celular', 'tablet', 'computador'))
);

create index if not exists page_views_created_idx on public.page_views (created_at desc);
create index if not exists page_views_business_idx on public.page_views (business_id, created_at desc);

alter table public.page_views enable row level security;

drop policy if exists page_views_admin_read on public.page_views;
create policy page_views_admin_read on public.page_views
  for select to authenticated
  using ((select private.is_platform_admin()));

revoke all on public.page_views from anon, authenticated;
grant select on public.page_views to authenticated;

-- Retorna 'ok', 'interno' (quem chamou é da casa: o navegador passa a não contar)
-- ou 'ignorado' (repetida, negócio inexistente ou dado inválido).
create or replace function public.registrar_visita(
  p_slug      text,
  p_path      text,
  p_visitante uuid,
  p_origem    text,
  p_aparelho  text
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid;
  v_path text := left(coalesce(p_path, ''), 200);
begin
  if p_visitante is null or char_length(v_path) < 1
     or p_aparelho not in ('celular', 'tablet', 'computador') then
    return 'ignorado';
  end if;

  if p_slug is not null then
    select id into v_business from public.businesses where slug = p_slug;
    if v_business is null then
      return 'ignorado';
    end if;
  end if;

  -- Visitas da casa não contam
  if (select auth.uid()) is not null then
    if private.is_platform_admin()
       or (v_business is not null and private.is_staff_of(v_business)) then
      return 'interno';
    end if;
  end if;

  -- Recarregar a mesma página em sequência não conta de novo
  if exists (
    select 1 from public.page_views
    where visitor = p_visitante and path = v_path
      and business_id is not distinct from v_business
      and created_at > now() - interval '30 seconds'
  ) then
    return 'ignorado';
  end if;

  insert into public.page_views (business_id, visitor, path, origin, device)
  values (
    v_business,
    p_visitante,
    v_path,
    nullif(left(btrim(coalesce(p_origem, '')), 100), ''),
    p_aparelho
  );
  return 'ok';
end;
$$;

revoke all on function public.registrar_visita(text, text, uuid, text, text) from public;
grant execute on function public.registrar_visita(text, text, uuid, text, text) to anon, authenticated;

-- Resumo por negócio para o painel de prospecção (só o administrador).
create or replace function public.visitas_por_negocio()
returns table (
  slug text,
  visitas bigint,
  visitantes bigint,
  ultima timestamptz,
  viu_como_funciona boolean,
  visitas_7d bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.slug,
         count(*),
         count(distinct v.visitor),
         max(v.created_at),
         bool_or(v.path like '/como-funciona%'),
         count(*) filter (where v.created_at > now() - interval '7 days')
  from public.page_views v
  join public.businesses b on b.id = v.business_id
  where private.is_platform_admin()
  group by b.slug;
$$;

revoke all on function public.visitas_por_negocio() from public;
grant execute on function public.visitas_por_negocio() to authenticated;
