-- Avisos no celular: cada pessoa escolhe de quem e quais avisos recebe (Agenda → Avisos → Configurar).
--
-- business_staff.avisos_escopo: 'meus' (só os agendamentos dela) ou 'equipe' (de todos); nulo = o padrão de antes
--   (dono e quem gerencia a agenda da equipe: equipe; os demais: meus). 'equipe' só vale para quem vê a agenda da
--   equipe (dono, ver_equipe, gerenciar_equipe); se o acesso cair para 'propria', volta a ser só os dela.
-- business_staff.avisos_eventos: quais avisos (novo, cancelado, remarcado); padrão: os três.
-- Leitura: meus_avisos(negócio); gravação: salvar_avisos(negócio, escopo, eventos), sempre da própria pessoa.
-- O envio (dados_aviso_equipe, chamado pela Edge Function avisar-equipe) passa a receber o evento e filtra.
-- O assistente da ajuda ganha a ação meus_avisos (ramo no executor e retrato em assistente_contexto).

alter table public.business_staff
  add column if not exists avisos_escopo text check (avisos_escopo in ('meus', 'equipe')),
  add column if not exists avisos_eventos text[] not null default array['novo', 'cancelado', 'remarcado']
    check (avisos_eventos <@ array['novo', 'cancelado', 'remarcado']);

comment on column public.business_staff.avisos_escopo is
  'Avisos no celular: meus (só os próprios agendamentos) ou equipe (todos). Nulo = padrão (dono/gerenciar_equipe: equipe).';
comment on column public.business_staff.avisos_eventos is 'Avisos no celular que a pessoa quer receber: novo, cancelado, remarcado.';

-- Escopo que vale de fato para uma pessoa da equipe
create or replace function private.avisos_da_equipe(p_escopo text, p_role text, p_acesso text)
returns boolean
language sql
immutable
set search_path to ''
as $$
  select case
    when not (p_role = 'owner' or p_acesso in ('ver_equipe', 'gerenciar_equipe')) then false
    when p_escopo is null then p_role = 'owner' or p_acesso = 'gerenciar_equipe'
    else p_escopo = 'equipe'
  end
$$;

-- Preferências de quem está logado nesse negócio (nulo se não é da equipe, ex.: suporte da plataforma)
create or replace function public.meus_avisos(p_business uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select jsonb_build_object(
    'equipe', private.avisos_da_equipe(s.avisos_escopo, s.role, s.agenda_access),
    'pode_equipe', s.role = 'owner' or s.agenda_access in ('ver_equipe', 'gerenciar_equipe'),
    'tem_profissional', exists (select 1 from public.barbers b where b.staff_id = s.id),
    'eventos', to_jsonb(s.avisos_eventos))
  from public.business_staff s
  where s.business_id = p_business and s.email = lower((select auth.jwt()) ->> 'email')
  limit 1
$$;
revoke all on function public.meus_avisos(uuid) from public, anon;
grant execute on function public.meus_avisos(uuid) to authenticated;

-- Grava as preferências da própria pessoa (escopo nulo = não muda; eventos nulo = não muda)
create or replace function public.salvar_avisos(p_business uuid, p_escopo text, p_eventos text[])
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
begin
  if p_escopo is not null and p_escopo not in ('meus', 'equipe') then
    raise exception 'escopo_invalido' using errcode = '22023';
  end if;
  if p_eventos is not null and not (p_eventos <@ array['novo', 'cancelado', 'remarcado']) then
    raise exception 'evento_invalido' using errcode = '22023';
  end if;
  update public.business_staff s set
    avisos_escopo = coalesce(p_escopo, s.avisos_escopo),
    avisos_eventos = coalesce((select array_agg(distinct e order by e) from unnest(p_eventos) e), case when p_eventos is null then s.avisos_eventos else '{}' end)
  where s.business_id = p_business and s.email = lower((select auth.jwt()) ->> 'email');
  if not found then
    raise exception 'sem_acesso' using errcode = '42501';
  end if;
  return public.meus_avisos(p_business);
end;
$$;
revoke all on function public.salvar_avisos(uuid, text, text[]) from public, anon;
grant execute on function public.salvar_avisos(uuid, text, text[]) to authenticated;

-- Dados do aviso para a função "avisar-equipe": agora com o evento, para filtrar pelas preferências de cada pessoa
drop function if exists public.dados_aviso_equipe(uuid, text);
create or replace function public.dados_aviso_equipe(p_appointment uuid, p_segredo text, p_evento text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  if p_segredo is distinct from (select valor from private.config_push where chave = 'segredo') then
    raise exception 'sem_permissao';
  end if;
  select jsonb_build_object(
    'negocio', biz.slug,
    'dominio', biz.custom_domain,
    'cliente', coalesce(a.client_name, c.name, 'Cliente'),
    'servico', s.name,
    'profissional', b.name,
    'data', a.date,
    'inicio', a.start_time,
    'vapid_publica', (select valor from private.config_push where chave = 'vapid_publica'),
    'vapid_privada', (select valor from private.config_push where chave = 'vapid_privada'),
    'inscricoes', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'endpoint', p.endpoint, 'p256dh', p.p256dh, 'auth', p.auth))
      from public.push_inscricoes p
      join public.business_staff st on st.business_id = p.business_id and st.email = p.email
      where p.business_id = biz.id
        and (st.id = b.staff_id or private.avisos_da_equipe(st.avisos_escopo, st.role, st.agenda_access))
        and (p_evento is null or p_evento = any (st.avisos_eventos))
    ), '[]'::jsonb)
  ) into r
  from public.appointments a
  join public.barbers b on b.id = a.barber_id
  join public.businesses biz on biz.id = b.business_id
  left join public.services s on s.id = a.service_id
  left join public.clients c on c.id = a.client_id
  where a.id = p_appointment;
  return r;
end;
$$;
revoke all on function public.dados_aviso_equipe(uuid, text, text) from public, anon, authenticated;
grant execute on function public.dados_aviso_equipe(uuid, text, text) to service_role;

-- Assistente: retrato com as preferências de avisos de quem pergunta
create or replace function public.assistente_contexto(p_business uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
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
        and not exists (select 1 from public.barbers p where p.staff_id = s.id)), '[]'),
    'meus_avisos', public.meus_avisos(p_business)
  );
$function$;

-- Assistente: executor com o ramo meus_avisos (todos os ramos anteriores iguais)
create or replace function public.ajuda_ia_executar(p_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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

    -- Agenda → Avisos → Configurar (preferência da própria pessoa)
    when 'meus_avisos' then
      perform public.salvar_avisos(v_biz, a->>'escopo', array(select jsonb_array_elements_text(a->'eventos')));
      n := 1;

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
$function$;
