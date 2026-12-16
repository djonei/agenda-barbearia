-- Domínio escolhido → ativo, depois da verificação (Edge Function verificar-dominio, página /clientes).
create or replace function public.admin_ativar_dominio(p_business uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dominio text;
begin
  if not private.is_platform_admin() then
    raise exception 'acesso_negado' using errcode = '42501';
  end if;
  select dominio_escolhido into v_dominio from public.businesses where id = p_business for update;
  if v_dominio is null then raise exception 'sem_dominio'; end if;
  if exists (select 1 from public.businesses x where x.id <> p_business and x.custom_domain in (v_dominio, 'www.' || v_dominio)) then
    raise exception 'dominio_em_uso';
  end if;
  update public.businesses set custom_domain = v_dominio, dominio_escolhido = null where id = p_business;
  return v_dominio;
end;
$$;
revoke all on function public.admin_ativar_dominio(uuid) from public, anon;
grant execute on function public.admin_ativar_dominio(uuid) to authenticated;

-- A lista de Clientes mostra o domínio escolhido (ainda não ativo)
do $m$
declare
  d text := pg_get_functiondef('public.admin_clientes()'::regprocedure);
  n text := replace(d, $a$'custom_domain', b.custom_domain,$a$, $a$'custom_domain', b.custom_domain,
      'dominio_escolhido', b.dominio_escolhido,$a$);
begin
  if n = d then raise exception 'admin_clientes mudou: revisar esta migração'; end if;
  execute n;
end;
$m$;
