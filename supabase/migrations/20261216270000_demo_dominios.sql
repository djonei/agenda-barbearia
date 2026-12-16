-- Nomes de site sugeridos na página Como funciona da demo (businesses.domain_suggestions).
-- Gerar demo / Refazer logo (src/lib/demo-prospect.ts) consultam o Registro.br e gravam até 3 nomes livres.
create or replace function public.admin_salvar_dominios(p_business uuid, p_dominios text[])
returns void
language plpgsql
security definer
set search_path to ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'acesso_negado' using errcode = '42501';
  end if;
  if coalesce(array_length(p_dominios, 1), 0) not between 1 and 3
     or exists (select 1 from unnest(p_dominios) d where d !~ '^[a-z0-9][a-z0-9-]{0,25}\.com\.br$') then
    raise exception 'dominios_invalidos';
  end if;
  update public.businesses set domain_suggestions = p_dominios where id = p_business;
  if not found then
    raise exception 'negocio_inexistente';
  end if;
end;
$$;

revoke all on function public.admin_salvar_dominios(uuid, text[]) from public, anon;
grant execute on function public.admin_salvar_dominios(uuid, text[]) to authenticated;
