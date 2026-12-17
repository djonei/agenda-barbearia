-- Fila do "Gerar demo" no servidor (antes ficava na aba do navegador e sumia ao recarregar a página).
-- Clicar em Gerar demo só grava o pedido no cartão (admin_pedir_demo → imagens_estado = 'fila'). A Edge Function
-- fila-demos faz uma demo por vez: fila_demo_proxima escolhe a mais antiga e marca 'criando' → admin_criar_demo →
-- nomes de site → gerar-logo ('logo') → gerar-icone ('icones') → nulo. No fim de cada uma, a próxima começa sozinha;
-- a rotina fila-demos (pg_cron, todo minuto) garante que a fila ande e marca como 'interrompida' a etapa parada há
-- mais de 6 minutos. As funções do servidor chamam as admin_* com a service role (sem sessão de administrador).

alter table public.prospects drop constraint if exists prospects_imagens_estado_check;
alter table public.prospects add constraint prospects_imagens_estado_check
  check (imagens_estado in ('fila', 'criando', 'logo', 'icones', 'erro'));

-- As funções da demo aceitam também a service role (Edge Functions da fila), além do administrador logado
do $m$
declare
  f regprocedure;
begin
  foreach f in array array[
    'public.admin_criar_demo(uuid)'::regprocedure,
    'public.admin_salvar_logos(uuid, text[])'::regprocedure,
    'public.admin_salvar_icones(uuid, text[], text)'::regprocedure,
    'public.admin_salvar_dominios(uuid, text[])'::regprocedure
  ] loop
    execute replace(
      pg_get_functiondef(f),
      'if not private.is_platform_admin() then',
      'if not (private.is_platform_admin() or coalesce(auth.jwt()->>''role'', '''') = ''service_role'') then'
    );
  end loop;
end
$m$;

-- Pedido do botão Gerar demo: confere o que o admin_criar_demo vai exigir e põe o cartão na fila
create or replace function public.admin_pedir_demo(p_prospect uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  pr public.prospects%rowtype;
begin
  if not private.is_platform_admin() then
    raise exception 'acesso_negado' using errcode = '42501';
  end if;
  select * into pr from public.prospects where id = p_prospect for update;
  if not found then raise exception 'prospect_inexistente'; end if;
  if pr.demo_ficha is null or not (pr.demo_ficha ? 'conferida_em') then raise exception 'ficha_incompleta'; end if;
  if pr.demo_slug is not null or pr.status <> 'novo' or pr.excluido_em is not null then
    raise exception 'demo_ja_criada';
  end if;
  if pr.whatsapp_conferido in ('nao_tem', 'sem_numero') then raise exception 'sem_whatsapp'; end if;
  if pr.imagens_estado in ('fila', 'criando') then return; end if;
  update public.prospects
     set imagens_estado = 'fila', imagens_erro = null, imagens_desde = now()
   where id = p_prospect;
end;
$$;
revoke all on function public.admin_pedir_demo(uuid) from public, anon;
grant execute on function public.admin_pedir_demo(uuid) to authenticated;

-- Próxima demo da fila (só a Edge Function fila-demos, com a service role). Uma por vez: se alguma geração está
-- andando (da fila ou do modal Ver imagens), devolve nulo. Etapa parada há mais de 6 min vira erro 'interrompida'.
create or replace function public.fila_demo_proxima()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v uuid;
begin
  perform pg_advisory_xact_lock(hashtext('fila_demos'));
  update public.prospects
     set imagens_estado = 'erro', imagens_erro = 'interrompida'
   where imagens_estado in ('criando', 'logo', 'icones') and imagens_desde < now() - interval '6 minutes';
  if exists (select 1 from public.prospects where imagens_estado in ('criando', 'logo', 'icones')) then
    return null;
  end if;
  select id into v from public.prospects where imagens_estado = 'fila' order by imagens_desde, id limit 1;
  if v is null then return null; end if;
  update public.prospects set imagens_estado = 'criando', imagens_erro = null, imagens_desde = now() where id = v;
  return v;
end;
$$;
revoke all on function public.fila_demo_proxima() from public, anon, authenticated;
grant execute on function public.fila_demo_proxima() to service_role;

-- Rotina de cada minuto: só chama a fila-demos quando há pedido esperando ou etapa parada
create or replace function private.fila_demos_cron()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.prospects
     where imagens_estado = 'fila'
        or (imagens_estado in ('criando', 'logo', 'icones') and imagens_desde < now() - interval '6 minutes')
  ) then
    perform net.http_post(
      url := 'https://ofmfgrwtrpuoihajenia.supabase.co/functions/v1/fila-demos',
      body := '{}'::jsonb,
      headers := '{"Content-Type": "application/json"}'::jsonb
    );
  end if;
end;
$$;
revoke all on function private.fila_demos_cron() from public, anon, authenticated;

select cron.schedule('fila-demos', '* * * * *', 'select private.fila_demos_cron()');
