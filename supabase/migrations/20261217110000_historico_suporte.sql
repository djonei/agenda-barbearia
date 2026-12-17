-- Histórico das configurações: correção do dono (17/12/2026).
-- O suporte (administrador da plataforma) editando o painel de um cliente FICA registrado, como "Suporte meunegocio.vip".
-- Ficam de fora só as gravações das páginas da plataforma (/prospeccao e /clientes), que passam pelas funções admin_*:
-- elas marcam a transação com app.origem = 'plataforma'. As Edge Functions que gravam com a chave de serviço já
-- ficam de fora por não terem login.

create or replace function private.registrar_historico()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_uid uuid := auth.uid();
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_reg jsonb := coalesce(v_new, v_old);
  v_acao text := case tg_op when 'INSERT' then 'criou' when 'UPDATE' then 'alterou' else 'removeu' end;
  v_biz uuid;
  v_barber uuid;
  v_alvo text;
  v_quem text;
  v_origem text := case when current_setting('app.origem', true) = 'assistente' then 'assistente' else 'painel' end;
  v_antes jsonb := '{}';
  v_depois jsonb := '{}';
  v_regras text[] := array['antecedencia_minutos', 'janela_dias', 'cancelar_ate_horas', 'booking_guest', 'booking_account'];
  c text;
  a jsonb;
  d jsonb;
begin
  -- Sem login (rotinas), páginas da plataforma (Prospecção e Clientes) e mudanças feitas por outro trigger: não registra
  if v_uid is null or pg_trigger_depth() > 1 or current_setting('app.origem', true) = 'plataforma' then
    return null;
  end if;

  foreach c in array private.historico_campos(tg_table_name) loop
    if tg_op = 'UPDATE' then
      if v_old -> c is distinct from v_new -> c then
        v_antes := v_antes || jsonb_build_object(c, v_old -> c);
        v_depois := v_depois || jsonb_build_object(c, v_new -> c);
      end if;
    elsif tg_op = 'INSERT' then
      if jsonb_typeof(v_new -> c) <> 'null' then v_depois := v_depois || jsonb_build_object(c, v_new -> c); end if;
    else
      if jsonb_typeof(v_old -> c) <> 'null' then v_antes := v_antes || jsonb_build_object(c, v_old -> c); end if;
    end if;
  end loop;
  if tg_op = 'UPDATE' and v_antes = '{}'::jsonb then
    return null;  -- salvou sem mudar nada que interessa
  end if;

  -- Negócio, profissional e nome do item
  case tg_table_name
    when 'businesses' then v_biz := (v_reg ->> 'id')::uuid;
    when 'catalogo_servicos' then v_biz := (v_reg ->> 'business_id')::uuid; v_alvo := v_reg ->> 'name';
    when 'barbers' then v_biz := (v_reg ->> 'business_id')::uuid; v_barber := (v_reg ->> 'id')::uuid; v_alvo := v_reg ->> 'name';
    when 'business_staff' then
      v_biz := (v_reg ->> 'business_id')::uuid;
      select b.id, b.name into v_barber, v_alvo from public.barbers b where b.staff_id = (v_reg ->> 'id')::uuid limit 1;
      v_alvo := coalesce(v_alvo, v_reg ->> 'nome', v_reg ->> 'email');
    else
      v_barber := (v_reg ->> 'barber_id')::uuid;
      select b.business_id, b.name into v_biz, v_alvo from public.barbers b where b.id = v_barber;
      if tg_table_name = 'barber_schedules' then
        v_alvo := v_alvo || ' · ' || (array['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'])[(v_reg ->> 'day_of_week')::int + 1];
      elsif tg_table_name = 'services' then
        v_alvo := coalesce((select cs.name from public.catalogo_servicos cs where cs.id = (v_reg ->> 'catalogo_id')::uuid), v_reg ->> 'name')
          || ' · ' || v_alvo;
      end if;
  end case;
  if v_biz is null then
    return null;
  end if;

  -- Quem fez: o nome na equipe; o suporte da plataforma (fora da equipe) aparece como tal
  select coalesce(b.name, s.nome, split_part(s.email, '@', 1)) into v_quem
  from public.business_staff s left join public.barbers b on b.staff_id = s.id
  where s.business_id = v_biz and s.email = lower((select auth.jwt()) ->> 'email')
  limit 1;
  if v_quem is null and private.is_platform_admin() then
    v_quem := 'Suporte meunegocio.vip';
  end if;
  v_quem := coalesce(v_quem, split_part((select auth.jwt()) ->> 'email', '@', 1), 'Equipe');

  -- Meu site e Regras ficam em entradas separadas (filtros diferentes)
  if tg_table_name = 'businesses' then
    for a, d, c in
      select jsonb_object_agg(k, v_antes -> k), jsonb_object_agg(k, v_depois -> k), area
      from (select k, case when k = any (v_regras) then 'regras' else 'site' end as area from jsonb_object_keys(v_antes) k) x
      group by area
    loop
      insert into private.historico_config (business_id, area, tabela, registro_id, acao, alvo, antes, depois, quem, quem_nome, origem)
      values (v_biz, c, tg_table_name, v_reg ->> 'id', v_acao, null, a, d, v_uid, v_quem, v_origem);
    end loop;
    return null;
  end if;

  insert into private.historico_config (business_id, area, tabela, registro_id, acao, barber_id, alvo, antes, depois, quem, quem_nome, origem)
  values (
    v_biz,
    case tg_table_name
      when 'catalogo_servicos' then 'servicos' when 'services' then 'servicos'
      when 'barbers' then 'equipe' when 'business_staff' then 'equipe'
      when 'barber_schedules' then 'horarios' when 'comissoes' then 'comissao'
      when 'blocked_slots' then 'ausencias' end,
    tg_table_name,
    coalesce(v_reg ->> 'id', v_reg ->> 'barber_id'),
    v_acao, v_barber, v_alvo,
    nullif(v_antes, '{}'::jsonb), nullif(v_depois, '{}'::jsonb),
    v_uid, v_quem, v_origem);
  return null;
end;
$$;
revoke all on function private.registrar_historico() from public, anon, authenticated;

-- Funções das páginas da plataforma que gravam: marcam a transação para o histórico ignorar.
-- (Insere a marca logo depois do "begin" de cada uma; admin_clientes só lê e fica como está.)
do $m$
declare
  f regprocedure;
  d text;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('admin_criar_demo', 'admin_virar_cliente', 'admin_salvar_cliente', 'admin_salvar_dominios',
                        'admin_salvar_logos', 'admin_salvar_icones', 'admin_ativar_dominio',
                        'admin_registrar_pagamento', 'admin_excluir_pagamento')
  loop
    d := pg_get_functiondef(f);
    if position('app.origem' in d) > 0 then continue; end if;
    if (select count(*) from regexp_matches(d, E'\nbegin\n', 'g')) <> 1 then
      raise exception 'função % sem um único begin', f;
    end if;
    execute replace(d, E'\nbegin\n', E'\nbegin\n  perform set_config(''app.origem'', ''plataforma'', true);  -- histórico ignora (página da plataforma)\n');
  end loop;
end
$m$;
