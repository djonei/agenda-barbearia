-- Prospecção → "Ver imagens": o administrador da plataforma escolhe qual das logos geradas o site usa.
-- (O ícone é escolhido com admin_salvar_icones, mandando as mesmas opções e o novo escolhido.)
create or replace function public.admin_usar_logo(p_business uuid, p_url text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('app.origem', 'plataforma', true);  -- histórico ignora (página da plataforma)
  if not private.is_platform_admin() then
    raise exception 'acesso_negado' using errcode = '42501';
  end if;
  update public.businesses set logo_url = p_url
  where id = p_business and p_url = any (coalesce(logo_options, '{}'));
  if not found then
    raise exception 'opcao_invalida';
  end if;
end;
$$;

revoke execute on function public.admin_usar_logo(uuid, text) from public, anon;
grant execute on function public.admin_usar_logo(uuid, text) to authenticated;
