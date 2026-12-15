-- Ícones do app gerados pela plataforma (página /clientes → "Gerar ícone do app").
-- A Edge Function gerar-icone cria 3 opções, grava as imagens na pasta pública "logos"
-- (<business_id>/icone-<data>-<n>.png) e chama admin_salvar_icones, que guarda as opções e escolhe uma.
-- O dono troca entre as opções (ou envia o próprio ícone) em Meu site, atualizando businesses.icone_url.

alter table public.businesses add column if not exists icone_opcoes text[];
comment on column public.businesses.icone_opcoes is
  'Ícones do app gerados pela plataforma para o dono escolher em Meu site; o usado fica em icone_url.';

-- A função de geração confere se quem chamou é o administrador da plataforma antes de gastar créditos.
create or replace function public.sou_admin_da_plataforma()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_platform_admin();
$$;
revoke execute on function public.sou_admin_da_plataforma() from public, anon;
grant execute on function public.sou_admin_da_plataforma() to authenticated;

create or replace function public.admin_salvar_icones(p_business uuid, p_opcoes text[], p_escolhido text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_platform_admin() then
    raise exception 'acesso_negado' using errcode = '42501';
  end if;
  if coalesce(array_length(p_opcoes, 1), 0) = 0 or not (p_escolhido = any (p_opcoes)) then
    raise exception 'opcoes_invalidas';
  end if;
  update public.businesses set icone_opcoes = p_opcoes, icone_url = p_escolhido where id = p_business;
  if not found then
    raise exception 'negocio_inexistente';
  end if;
end;
$$;
revoke execute on function public.admin_salvar_icones(uuid, text[], text) from public, anon;
grant execute on function public.admin_salvar_icones(uuid, text[], text) to authenticated;
