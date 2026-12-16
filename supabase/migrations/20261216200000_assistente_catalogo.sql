-- Assistente da ajuda: catálogo completo de configurações que ele pode fazer pela conversa.
-- Catálogo (descrição, quem pode, parâmetros, validação): supabase/functions/perguntar-ajuda/acoes.ts.
-- Aqui: o retrato do negócio que o assistente recebe (assistente_contexto) e o executor (ajuda_ia_executar).
--
-- Segurança: as duas funções rodam com as permissões de quem está no painel (security invoker), então as
-- políticas das tabelas decidem o que cada um pode alterar, igual às telas. Além disso, o executor confere que
-- tudo pertence ao negócio da pergunta e que cada alteração realmente aconteceu (linha alterada).
-- A proposta guardada na pergunta é tomada uma vez só; se qualquer passo falhar, nada fica gravado.

-- Formato da proposta: lista de ações [{tipo, ...}], com os ids já resolvidos pelo assistente
comment on column private.ajuda_ia_perguntas.acao is
  'Mudanças propostas pelo assistente: lista [{tipo, ...}] (ver acoes.ts e ajuda_ia_executar). Nulo = nenhuma.';

-- Retrato das configurações do negócio, limitado ao que quem pergunta pode ver
create or replace function public.assistente_contexto(p_business uuid)
returns jsonb
language sql
stable
security invoker
set search_path to ''
as $$
  select jsonb_build_object(
    'negocio', (select jsonb_build_object(
        'antecedencia_minutos', b.antecedencia_minutos, 'janela_dias', b.janela_dias,
        'cancelar_ate_horas', b.cancelar_ate_horas, 'booking_guest', b.booking_guest, 'booking_account', b.booking_account)
      from public.businesses b where b.id = p_business),
    'profissionais', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'nome', p.name, 'ativo', p.active,
        'acesso', s.agenda_access, 'dono', s.role = 'owner', 'tem_acesso', s.id is not null) order by p.name)
      from public.barbers p left join public.business_staff s on s.id = p.staff_id
      where p.business_id = p_business), '[]'),
    'comissoes', coalesce((select jsonb_agg(jsonb_build_object('profissional', c.barber_id, 'percentual', c.percentual))
      from public.comissoes c join public.barbers p on p.id = c.barber_id where p.business_id = p_business), '[]'),
    'servicos', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'nome', c.name, 'preco', c.price, 'duracao', c.duration_minutes,
        'intervalo', c.intervalo_minutos, 'ativo', c.active, 'descricao', c.description) order by c.position, c.name)
      from public.catalogo_servicos c where c.business_id = p_business), '[]'),
    'servicos_profissional', coalesce((select jsonb_agg(jsonb_build_object(
        'profissional', s.barber_id, 'servico', s.catalogo_id, 'faz', s.oferece,
        'preco', case when s.preco_proprio then s.price end, 'duracao', case when s.duracao_propria then s.duration_minutes end))
      from public.services s join public.barbers p on p.id = s.barber_id where p.business_id = p_business), '[]'),
    'horarios', coalesce((select jsonb_agg(jsonb_build_object(
        'profissional', h.barber_id, 'dia', h.day_of_week, 'atende', h.active,
        'manha', case when h.morning_active then jsonb_build_array(to_char(h.morning_start, 'HH24:MI'), to_char(h.morning_end, 'HH24:MI')) end,
        'tarde', case when h.afternoon_active then jsonb_build_array(to_char(h.afternoon_start, 'HH24:MI'), to_char(h.afternoon_end, 'HH24:MI')) end,
        'grade', h.slot_duration_minutes) order by h.barber_id, h.day_of_week)
      from public.barber_schedules h join public.barbers p on p.id = h.barber_id where p.business_id = p_business), '[]'),
    'acessos', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'nome', s.nome, 'email', s.email, 'acesso', s.agenda_access) order by s.nome)
      from public.business_staff s
      where s.business_id = p_business and s.role = 'staff'
        and not exists (select 1 from public.barbers p where p.staff_id = s.id)), '[]')
  );
$$;

-- Toma a proposta pendente da pergunta (da própria pessoa) e marca como confirmada.
-- Se o executor falhar depois, a transação inteira é desfeita, inclusive esta marca.
create or replace function private.ajuda_ia_tomar_proposta(p_id uuid)
returns table (business_id uuid, acao jsonb)
language plpgsql
security definer
set search_path to ''
as $$
begin
  return query
  update private.ajuda_ia_perguntas q set acao_confirmada_em = now()
  where q.id = p_id and q.user_id = auth.uid() and q.acao is not null and q.acao_confirmada_em is null
  returning q.business_id, q.acao;
  if not found then
    raise exception 'sem_acao';
  end if;
end;
$$;
revoke all on function private.ajuda_ia_tomar_proposta(uuid) from public, anon;
grant execute on function private.ajuda_ia_tomar_proposta(uuid) to authenticated;

-- Horário: hh:mm válido
create or replace function private.hora_ok(p text)
returns boolean language sql immutable set search_path to '' as $$
  select p ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
$$;

drop function if exists public.ajuda_ia_executar(uuid);
create or replace function public.ajuda_ia_executar(p_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path to ''
as $$
declare
  v_biz uuid;
  v_acoes jsonb;
  a jsonb;
  it jsonb;
  d jsonb;
  n int;
  total int := 0;
  v_cat uuid;
  v_prof uuid;
  v_dono boolean;
  v_ini date;
  v_fim date;
  v_dia date;
begin
  select t.business_id, t.acao into v_biz, v_acoes from private.ajuda_ia_tomar_proposta(p_id) t;
  if jsonb_typeof(v_acoes) <> 'array' then
    raise exception 'acao_invalida';
  end if;
  v_dono := private.is_owner_of(v_biz);

  for a in select * from jsonb_array_elements(v_acoes) loop
    case a->>'tipo'

    -- Meu site → Regras de agendamento
    when 'regras' then
      if not v_dono then raise exception 'sem_permissao'; end if;
      update public.businesses set
        antecedencia_minutos = coalesce((a->>'antecedencia_minutos')::int, antecedencia_minutos),
        janela_dias = coalesce((a->>'janela_dias')::int, janela_dias),
        cancelar_ate_horas = coalesce((a->>'cancelar_ate_horas')::int, cancelar_ate_horas)
      where id = v_biz;
      get diagnostics n = row_count;

    -- Meu site → Como o cliente confirma o horário
    when 'modo_confirmacao' then
      if not v_dono then raise exception 'sem_permissao'; end if;
      update public.businesses set
        booking_guest = coalesce((a->>'sem_conta')::boolean, booking_guest),
        booking_account = coalesce((a->>'com_conta')::boolean, booking_account)
      where id = v_biz;
      get diagnostics n = row_count;

    -- Equipe → profissional → Comissão (percentual nulo = sem comissão)
    when 'comissao' then
      if not v_dono then raise exception 'sem_permissao'; end if;
      n := 0;
      for it in select * from jsonb_array_elements(a->'itens') loop
        if not exists (select 1 from public.barbers where id = (it->>'profissional')::uuid and business_id = v_biz) then
          raise exception 'profissional_invalido';
        end if;
        if it->'percentual' is null or jsonb_typeof(it->'percentual') = 'null' then
          delete from public.comissoes where barber_id = (it->>'profissional')::uuid;
        else
          insert into public.comissoes (barber_id, percentual, atualizado_em)
          values ((it->>'profissional')::uuid, (it->>'percentual')::numeric, now())
          on conflict (barber_id) do update set percentual = excluded.percentual, atualizado_em = now();
        end if;
        n := n + 1;
      end loop;

    -- Serviços → novo serviço (e quem faz)
    when 'criar_servico' then
      if not v_dono then raise exception 'sem_permissao'; end if;
      insert into public.catalogo_servicos (business_id, name, description, duration_minutes, price, intervalo_minutos, active, position)
      values (v_biz, btrim(a->>'nome'), nullif(btrim(coalesce(a->>'descricao', '')), ''), (a->>'duracao')::int,
        (a->>'preco')::numeric, coalesce((a->>'intervalo')::int, 0), true,
        coalesce((select max(position) + 1 from public.catalogo_servicos where business_id = v_biz), 1))
      returning id into v_cat;
      for it in select * from jsonb_array_elements(coalesce(a->'profissionais', '[]')) loop
        if not exists (select 1 from public.barbers where id = (it #>> '{}')::uuid and business_id = v_biz) then
          raise exception 'profissional_invalido';
        end if;
        insert into public.services (barber_id, catalogo_id, oferece) values ((it #>> '{}')::uuid, v_cat, true);
      end loop;
      n := 1;

    -- Serviços → alterar um serviço (nulo = não muda)
    when 'alterar_servico' then
      if not v_dono then raise exception 'sem_permissao'; end if;
      update public.catalogo_servicos set
        name = coalesce(btrim(a->>'nome'), name),
        description = case when a ? 'descricao' and jsonb_typeof(a->'descricao') <> 'null' then nullif(btrim(a->>'descricao'), '') else description end,
        price = coalesce((a->>'preco')::numeric, price),
        duration_minutes = coalesce((a->>'duracao')::int, duration_minutes),
        intervalo_minutos = coalesce((a->>'intervalo')::int, intervalo_minutos),
        active = coalesce((a->>'ativo')::boolean, active)
      where id = (a->>'servico')::uuid and business_id = v_biz;
      get diagnostics n = row_count;

    -- Equipe → profissional → Serviços (faz ou não, preço e duração próprios)
    when 'servicos_do_profissional' then
      v_prof := (a->>'profissional')::uuid;
      if not exists (select 1 from public.barbers where id = v_prof and business_id = v_biz) then
        raise exception 'profissional_invalido';
      end if;
      n := 0;
      for it in select * from jsonb_array_elements(a->'itens') loop
        if not exists (select 1 from public.catalogo_servicos where id = (it->>'servico')::uuid and business_id = v_biz) then
          raise exception 'servico_invalido';
        end if;
        update public.services set
          oferece = coalesce((it->>'faz')::boolean, oferece),
          preco_proprio = case when (it->>'padrao')::boolean then false when it->>'preco' is not null then true else preco_proprio end,
          price = case when (it->>'padrao')::boolean then null when it->>'preco' is not null then (it->>'preco')::numeric else price end,
          duracao_propria = case when (it->>'padrao')::boolean then false when it->>'duracao' is not null then true else duracao_propria end,
          duration_minutes = case when (it->>'padrao')::boolean then null when it->>'duracao' is not null then (it->>'duracao')::int else duration_minutes end
        where barber_id = v_prof and catalogo_id = (it->>'servico')::uuid;
        get diagnostics n = row_count;
        if n = 0 then
          if coalesce((it->>'faz')::boolean, true) then
            insert into public.services (barber_id, catalogo_id, oferece, preco_proprio, price, duracao_propria, duration_minutes)
            values (v_prof, (it->>'servico')::uuid, true,
              it->>'preco' is not null, (it->>'preco')::numeric, it->>'duracao' is not null, (it->>'duracao')::int);
            get diagnostics n = row_count;
          else
            n := 1;  -- não fazia e continua não fazendo
          end if;
        end if;
        if n = 0 then raise exception 'sem_permissao'; end if;
      end loop;
      n := 1;

    -- Equipe → profissional → Horários de atendimento (só os dias informados)
    when 'horario_atendimento' then
      v_prof := (a->>'profissional')::uuid;
      if not exists (select 1 from public.barbers where id = v_prof and business_id = v_biz) then
        raise exception 'profissional_invalido';
      end if;
      for d in select * from jsonb_array_elements(a->'dias') loop
        update public.barber_schedules set
          active = (d->>'atende')::boolean,
          morning_active = d->'manha' is not null and jsonb_typeof(d->'manha') = 'array',
          morning_start = coalesce((d->'manha'->>0)::time, morning_start),
          morning_end = coalesce((d->'manha'->>1)::time, morning_end),
          afternoon_active = d->'tarde' is not null and jsonb_typeof(d->'tarde') = 'array',
          afternoon_start = coalesce((d->'tarde'->>0)::time, afternoon_start),
          afternoon_end = coalesce((d->'tarde'->>1)::time, afternoon_end),
          slot_duration_minutes = coalesce((d->>'grade')::int, slot_duration_minutes),
          start_time = coalesce(least((d->'manha'->>0)::time, (d->'tarde'->>0)::time), start_time),
          end_time = coalesce(greatest((d->'manha'->>1)::time, (d->'tarde'->>1)::time), end_time)
        where barber_id = v_prof and day_of_week = (d->>'dia')::int;
        get diagnostics n = row_count;
        if n = 0 then
          insert into public.barber_schedules (barber_id, day_of_week, active, morning_active, morning_start, morning_end,
            afternoon_active, afternoon_start, afternoon_end, slot_duration_minutes, start_time, end_time)
          values (v_prof, (d->>'dia')::int, (d->>'atende')::boolean,
            jsonb_typeof(d->'manha') = 'array', coalesce((d->'manha'->>0)::time, '09:00'), coalesce((d->'manha'->>1)::time, '12:00'),
            jsonb_typeof(d->'tarde') = 'array', coalesce((d->'tarde'->>0)::time, '13:00'), coalesce((d->'tarde'->>1)::time, '19:00'),
            coalesce((d->>'grade')::int, 30),
            coalesce(least((d->'manha'->>0)::time, (d->'tarde'->>0)::time), '09:00'),
            coalesce(greatest((d->'manha'->>1)::time, (d->'tarde'->>1)::time), '19:00'));
          get diagnostics n = row_count;
        end if;
        if n = 0 then raise exception 'sem_permissao'; end if;
      end loop;
      n := 1;

    -- Equipe → profissional → Acesso à agenda
    when 'acesso_agenda' then
      if not v_dono then raise exception 'sem_permissao'; end if;
      update public.business_staff s set agenda_access = a->>'acesso'
      from public.barbers p
      where p.id = (a->>'profissional')::uuid and p.business_id = v_biz and s.id = p.staff_id and s.role <> 'owner';
      get diagnostics n = row_count;

    -- Equipe → pausar ou reativar profissional (sai ou volta ao site)
    when 'ativar_profissional' then
      if not v_dono then raise exception 'sem_permissao'; end if;
      update public.barbers set active = (a->>'ativo')::boolean
      where id = (a->>'profissional')::uuid and business_id = v_biz;
      get diagnostics n = row_count;

    -- Equipe → profissional → nome
    when 'renomear_profissional' then
      if not v_dono then raise exception 'sem_permissao'; end if;
      update public.barbers set name = btrim(a->>'nome')
      where id = (a->>'profissional')::uuid and business_id = v_biz;
      get diagnostics n = row_count;

    -- Equipe → adicionar profissional
    when 'adicionar_profissional' then
      if not v_dono then raise exception 'sem_permissao'; end if;
      perform public.add_professional(v_biz, btrim(a->>'nome'), nullif(lower(btrim(coalesce(a->>'email', ''))), ''),
        (a->>'copiar_de')::uuid);
      n := 1;

    -- Equipe → Recepção e outros acessos
    when 'adicionar_acesso' then
      if not v_dono then raise exception 'sem_permissao'; end if;
      perform public.adicionar_acesso_painel(v_biz, btrim(a->>'nome'), lower(btrim(a->>'email')), a->>'acesso');
      n := 1;

    when 'alterar_acesso' then
      if not v_dono then raise exception 'sem_permissao'; end if;
      update public.business_staff set agenda_access = a->>'acesso'
      where id = (a->>'acesso_id')::uuid and business_id = v_biz and role = 'staff'
        and not exists (select 1 from public.barbers p where p.staff_id = business_staff.id);
      get diagnostics n = row_count;

    -- Ausências (folga, férias, compromisso): um registro por profissional e por dia
    when 'criar_ausencia' then
      v_ini := (a->>'data_inicio')::date;
      v_fim := coalesce((a->>'data_fim')::date, v_ini);
      if v_fim < v_ini or v_fim - v_ini > 90 then raise exception 'periodo_invalido'; end if;
      n := 0;
      for it in select * from jsonb_array_elements(a->'profissionais') loop
        if not exists (select 1 from public.barbers where id = (it #>> '{}')::uuid and business_id = v_biz) then
          raise exception 'profissional_invalido';
        end if;
        v_dia := v_ini;
        while v_dia <= v_fim loop
          insert into public.blocked_slots (barber_id, date, all_day, start_time, end_time, reason)
          values ((it #>> '{}')::uuid, v_dia, (a->>'dia_inteiro')::boolean,
            case when (a->>'dia_inteiro')::boolean then '00:00' else (a->>'inicio')::time end,
            case when (a->>'dia_inteiro')::boolean then '23:59' else (a->>'fim')::time end,
            nullif(btrim(coalesce(a->>'motivo', '')), ''));
          n := n + 1;
          v_dia := v_dia + 1;
        end loop;
      end loop;

    else
      raise exception 'acao_invalida';
    end case;

    if n = 0 then
      raise exception 'sem_permissao';
    end if;
    total := total + 1;
  end loop;

  return jsonb_build_object('ok', true, 'acoes', total);
end;
$$;

revoke all on function public.ajuda_ia_executar(uuid) from public, anon;
revoke all on function public.assistente_contexto(uuid) from public, anon;
grant execute on function public.ajuda_ia_executar(uuid) to authenticated;
grant execute on function public.assistente_contexto(uuid) to authenticated;
