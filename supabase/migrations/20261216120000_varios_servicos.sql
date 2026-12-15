-- Vários serviços num agendamento: o serviço principal continua em service_id e os demais em extras (na ordem).
-- Preço = soma dos preços; duração = soma das durações; intervalo depois = o maior entre os serviços.
-- servicos_descricao ("Corte + Barba") é gravada pelo banco só quando há extras; sem extras, vale o nome do serviço.
alter table public.appointments
  add column extras uuid[] not null default '{}',
  add column servicos_descricao text;

-- Lista completa (principal + extras), na ordem
create or replace function private.servicos_do_agendamento(p_service uuid, p_extras uuid[])
returns table(id uuid, ordem bigint) language sql immutable set search_path to '' as $f$
  select u.id, u.ordem from unnest(array[p_service] || coalesce(p_extras, '{}')) with ordinality u(id, ordem)
$f$;

create or replace function private.preco_servicos(p_service uuid, p_extras uuid[])
returns numeric language sql stable security definer set search_path to '' as $f$
  select sum(s.price) from private.servicos_do_agendamento(p_service, p_extras) u join public.services s on s.id = u.id
$f$;

create or replace function private.intervalo_servicos(p_service uuid, p_extras uuid[])
returns int language sql stable security definer set search_path to '' as $f$
  select coalesce(max(s.intervalo_minutos), 0) from private.servicos_do_agendamento(p_service, p_extras) u join public.services s on s.id = u.id
$f$;

create or replace function private.descricao_servicos(p_service uuid, p_extras uuid[])
returns text language sql stable security definer set search_path to '' as $f$
  select string_agg(s.name, ' + ' order by u.ordem) from private.servicos_do_agendamento(p_service, p_extras) u join public.services s on s.id = u.id
$f$;

-- Extras: até 4, sem repetir, do mesmo profissional
create or replace function private.extras_validos(p_barber uuid, p_service uuid, p_extras uuid[])
returns boolean language sql stable security definer set search_path to '' as $f$
  select cardinality(p_extras) <= 4
     and not (p_service = any(p_extras))
     and (select count(distinct x) from unnest(p_extras) x) = cardinality(p_extras)
     and (select count(*) from public.services s where s.id = any(p_extras) and s.barber_id = p_barber) = cardinality(p_extras)
$f$;

create or replace function private.appointments_extras()
returns trigger language plpgsql set search_path to '' as $f$
begin
  new.extras := coalesce(new.extras, '{}');
  if tg_op = 'INSERT' or (new.service_id, new.extras) is distinct from (old.service_id, old.extras) then
    if cardinality(new.extras) > 0 and not private.extras_validos(new.barber_id, new.service_id, new.extras) then
      raise exception 'servico_invalido';
    end if;
    new.servicos_descricao := case when cardinality(new.extras) > 0 then private.descricao_servicos(new.service_id, new.extras) end;
  elsif current_user in ('authenticated', 'anon') then
    new.servicos_descricao := old.servicos_descricao; -- pelo app não se altera à mão
  end if;
  return new;
end;
$f$;

-- Roda depois do guard (ordem alfabética) e antes do fim_ocupado e do preço
create trigger appointments_extras before insert or update on public.appointments
  for each row execute function private.appointments_extras();


CREATE OR REPLACE FUNCTION private.appointments_fim_ocupado()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_int int;
begin
  -- Recalcula ao criar, ao mudar o horário ou o serviço; senão mantém o intervalo de quando foi marcado
  if tg_op = 'INSERT' or (new.service_id, new.extras, new.start_time, new.end_time) is distinct from (old.service_id, old.extras, old.start_time, old.end_time)
     or new.fim_ocupado is null then
    v_int := private.intervalo_servicos(new.service_id, new.extras);
    -- Não passa da meia-noite
    new.fim_ocupado := case
      when extract(epoch from new.end_time) + v_int * 60 >= 86400 then time '23:59:59'
      else new.end_time + make_interval(mins => v_int) end;
  elsif current_user in ('authenticated', 'anon') then
    new.fim_ocupado := old.fim_ocupado; -- pelo app não se altera à mão
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION private.appointments_preco()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_app boolean := current_user in ('authenticated', 'anon');
begin
  if tg_op = 'INSERT' then
    if v_app or new.preco is null then
      new.preco := private.preco_servicos(new.service_id, new.extras);
    end if;
  elsif (new.service_id, new.extras) is distinct from (old.service_id, old.extras) then
    new.preco := private.preco_servicos(new.service_id, new.extras);
  elsif v_app then
    new.preco := old.preco;
  end if;
  return new;
end;
$function$;

drop function private.validar_horario_cliente(uuid, uuid, date, time);
CREATE OR REPLACE FUNCTION private.validar_horario_cliente(p_barber uuid, p_service uuid, p_date date, p_start time without time zone, p_extras uuid[] DEFAULT '{}'::uuid[])
 RETURNS time without time zone
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_now timestamp := (now() at time zone 'America/Sao_Paulo');
  v_duration int;
  v_end time;
  v_sched public.barber_schedules%rowtype;
  v_fits boolean := false;
  v_regras record;
begin
  if not exists (select 1 from public.services s where s.id = p_service and s.barber_id = p_barber and s.active)
     or (cardinality(p_extras) > 0 and not private.extras_validos(p_barber, p_service, p_extras))
     or exists (select 1 from public.services s where s.id = any(p_extras) and not s.active) then
    raise exception 'servico_invalido';
  end if;
  select sum(s.duration_minutes) into v_duration
  from private.servicos_do_agendamento(p_service, p_extras) u join public.services s on s.id = u.id;
  if v_duration is null then
    raise exception 'servico_invalido';
  end if;
  v_end := p_start + make_interval(mins => v_duration);
  if v_end <= p_start then
    raise exception 'horario_invalido';
  end if;
  -- Regras do negócio; a antecedência tem 15 minutos de folga para quem demora a confirmar
  select * into v_regras from private.regras_do_profissional(p_barber);
  if p_date + p_start < v_now + make_interval(mins => greatest(v_regras.antecedencia_minutos - 15, 0))
     or p_date > (v_now::date + v_regras.janela_dias) then
    raise exception 'horario_invalido';
  end if;
  select * into v_sched from public.barber_schedules
  where barber_id = p_barber and day_of_week = extract(dow from p_date)::int and active limit 1;
  if not found then
    raise exception 'horario_invalido';
  end if;
  if v_sched.morning_active and p_start >= v_sched.morning_start and v_end <= v_sched.morning_end then
    v_fits := true;
  elsif v_sched.afternoon_active and p_start >= v_sched.afternoon_start and v_end <= v_sched.afternoon_end then
    v_fits := true;
  elsif not coalesce(v_sched.morning_active, false) and not coalesce(v_sched.afternoon_active, false)
        and p_start >= v_sched.start_time and v_end <= v_sched.end_time then
    v_fits := true;
  end if;
  if not v_fits then
    raise exception 'horario_invalido';
  end if;
  if private.tem_ausencia(p_barber, p_date, p_start, v_end) then
    raise exception 'horario_ocupado';
  end if;
  return v_end;
end;
$function$;

drop function public.book_as_guest(uuid, uuid, date, time, text, text);
CREATE OR REPLACE FUNCTION public.book_as_guest(p_barber uuid, p_service uuid, p_date date, p_start time without time zone, p_name text, p_phone text, p_extras uuid[] DEFAULT '{}'::uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_business uuid;
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone text;
  v_end time;
  v_token uuid;
begin
  select b.business_id into v_business
  from public.barbers b
  join public.businesses biz on biz.id = b.business_id
  where b.id = p_barber and b.active and biz.status = 'active' and biz.booking_guest;
  if v_business is null then
    raise exception 'agendamento_indisponivel';
  end if;

  if char_length(v_name) < 2 or char_length(v_name) > 80 then
    raise exception 'nome_invalido';
  end if;
  if char_length(v_digits) in (12, 13) and left(v_digits, 2) = '55' then
    v_digits := substr(v_digits, 3);
  end if;
  if char_length(v_digits) not in (10, 11) or left(v_digits, 1) = '0' then
    raise exception 'telefone_invalido';
  end if;
  v_phone := '(' || left(v_digits, 2) || ') '
    || case when char_length(v_digits) = 11
         then substr(v_digits, 3, 5) || '-' || substr(v_digits, 8)
         else substr(v_digits, 3, 4) || '-' || substr(v_digits, 7) end;

  v_end := private.validar_horario_cliente(p_barber, p_service, p_date, p_start, coalesce(p_extras, '{}'));

  if (
    select count(*) from public.appointments a
    join public.barbers b on b.id = a.barber_id
    where b.business_id = v_business and a.status = 'active'
      and a.date >= (now() at time zone 'America/Sao_Paulo')::date
      and regexp_replace(coalesce(a.client_phone, ''), '\D', '', 'g') = v_digits
  ) >= 3 then
    raise exception 'limite_telefone';
  end if;
  if (
    select count(*) from public.appointments a
    join public.barbers b on b.id = a.barber_id
    where b.business_id = v_business and a.client_id is null
      and a.created_by = 'client' and a.created_at > now() - interval '10 minutes'
  ) >= 15 then
    raise exception 'limite_negocio';
  end if;

  insert into public.appointments
    (barber_id, client_id, client_name, client_phone, service_id, extras, date, start_time, end_time, status, created_by)
  values
    (p_barber, null, v_name, v_phone, p_service, coalesce(p_extras, '{}'), p_date, p_start, v_end, 'active', 'client')
  returning token_cliente into v_token;

  return v_token;
end;
$function$;
revoke all on function public.book_as_guest(uuid, uuid, date, time, text, text, uuid[]) from public;
grant execute on function public.book_as_guest(uuid, uuid, date, time, text, text, uuid[]) to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.appointments_cliente_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  -- Funções internas (security definer) e a equipe passam direto
  if current_user not in ('authenticated', 'anon') or private.pode_gerenciar_agenda(new.barber_id) then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- Pela tabela, o cliente só cancela; remarcar é pelo link (remarcar_por_token)
    if (new.barber_id, new.client_id, new.client_name, new.client_phone, new.service_id, new.extras, new.date,
        new.start_time, new.end_time, new.created_by, new.created_at, new.token_cliente, new.presenca)
       is distinct from
       (old.barber_id, old.client_id, old.client_name, old.client_phone, old.service_id, old.extras, old.date,
        old.start_time, old.end_time, old.created_by, old.created_at, old.token_cliente, old.presenca)
       or (new.status = 'active' and old.status <> 'active') then
      raise exception 'sem_permissao' using errcode = '42501';
    end if;
    if new.status = 'cancelled' and old.status = 'active' then
      -- Cliente com conta cancela pelo site só dentro do prazo do negócio
      if old.date + old.start_time < (now() at time zone 'America/Sao_Paulo')
           + make_interval(hours => (select r.cancelar_ate_horas from private.regras_do_profissional(old.barber_id) r)) then
        raise exception 'nao_pode_alterar';
      end if;
      new.cancelled_by := 'client';
    end if;
    return new;
  end if;

  if new.status <> 'active' or new.presenca is not null then
    raise exception 'horario_invalido';
  end if;
  if new.end_time <> private.validar_horario_cliente(new.barber_id, new.service_id, new.date, new.start_time, coalesce(new.extras, '{}')) then
    raise exception 'horario_invalido';
  end if;
  new.token_cliente := gen_random_uuid();
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.remarcar_por_token(p_token uuid, p_date date, p_start time without time zone)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v public.appointments%rowtype; v_end time;
begin
  select * into v from public.appointments where token_cliente = p_token for update;
  if not found or v.status <> 'active'
     or v.date + v.start_time < (now() at time zone 'America/Sao_Paulo') + make_interval(hours => (select r.cancelar_ate_horas from private.regras_do_profissional(v.barber_id) r)) then
    raise exception 'nao_pode_alterar';
  end if;
  v_end := private.validar_horario_cliente(v.barber_id, v.service_id, p_date, p_start, v.extras);
  perform set_config('app.ator', 'cliente', true);
  update public.appointments set date = p_date, start_time = p_start, end_time = v_end where id = v.id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.agendamento_por_token(p_token uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'negocio', biz.slug,
    'negocio_nome', biz.name,
    'profissional', jsonb_build_object('id', b.id, 'nome', b.name, 'slug', b.slug),
    'servico', jsonb_build_object('id', s.id, 'nome', coalesce(a.servicos_descricao, s.name),
      'duracao', (extract(epoch from a.end_time - a.start_time) / 60)::int, 'preco', coalesce(a.preco, s.price),
      'intervalo', private.intervalo_servicos(a.service_id, a.extras), 'extras', to_jsonb(a.extras)),
    'data', a.date,
    'inicio', a.start_time,
    'fim', a.end_time,
    'status', a.status,
    'cancelado_por', a.cancelled_by,
    'cliente', coalesce(a.client_name, c.name),
    'pode_alterar', a.status = 'active'
      and a.date + a.start_time >= (now() at time zone 'America/Sao_Paulo') + make_interval(hours => biz.cancelar_ate_horas),
    'cancelar_ate_horas', biz.cancelar_ate_horas,
    'antecedencia_minutos', biz.antecedencia_minutos,
    'janela_dias', biz.janela_dias
  )
  from public.appointments a
  join public.barbers b on b.id = a.barber_id
  join public.businesses biz on biz.id = b.business_id
  left join public.services s on s.id = a.service_id
  left join public.clients c on c.id = a.client_id
  where a.token_cliente = p_token;
$function$;

CREATE OR REPLACE FUNCTION public.dados_aviso_equipe(p_appointment uuid, p_segredo text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r jsonb;
begin
  if p_segredo is distinct from (select valor from private.config_push where chave = 'segredo') then
    raise exception 'sem_permissao';
  end if;
  select jsonb_build_object(
    'negocio', biz.slug,
    'dominio', biz.custom_domain,
    'cliente', coalesce(a.client_name, c.name, 'Cliente'),
    'servico', coalesce(a.servicos_descricao, s.name),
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
        and (st.role = 'owner' or st.agenda_access = 'gerenciar_equipe' or st.id = b.staff_id)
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
$function$;

CREATE OR REPLACE FUNCTION private.agendamentos_clientes(p_business uuid)
 RETURNS TABLE(id uuid, barber_id uuid, client_name text, client_phone text, fone text, date date, start_time time without time zone, end_time time without time zone, status text, presenca text, cancelled_by text, created_by text, preco numeric, profissional text, servico text, passado boolean, atendido boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with agora as (select (now() at time zone 'America/Sao_Paulo') as t),
  vis as (
    select b.id, b.name from public.barbers b
    where b.business_id = p_business and private.pode_gerenciar_agenda(b.id)
  )
  select a.id, a.barber_id, a.client_name, a.client_phone, private.fone_cliente(a.client_phone),
         a.date, a.start_time, a.end_time, a.status, a.presenca, a.cancelled_by, a.created_by,
         a.preco, v.name, coalesce(a.servicos_descricao, sv.name),
         (a.date + a.start_time) <= (select t from agora),
         (a.date + a.start_time) <= (select t from agora) and a.status = 'active' and a.presenca is null
  from public.appointments a
  join vis v on v.id = a.barber_id
  left join public.services sv on sv.id = a.service_id
  where private.fone_cliente(a.client_phone) is not null;
$function$;

CREATE OR REPLACE FUNCTION public.relatorio_negocio(p_business uuid, p_de date, p_ate date)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_dono   boolean := private.is_owner_of(p_business);
  v_agora  timestamp := now() at time zone 'America/Sao_Paulo';
  v_dias   int := p_ate - p_de + 1;
  v_ant_de date := p_de - (p_ate - p_de + 1);
  v_ant_ate date := p_de - 1;
  r jsonb;
begin
  if p_de is null or p_ate is null or p_ate < p_de or v_dias > 366 then
    raise exception 'periodo_invalido' using errcode = '22023';
  end if;
  -- Mês fechado compara com o mês anterior inteiro; outros períodos, com os mesmos dias imediatamente antes
  if extract(day from p_de) = 1 and p_ate = (date_trunc('month', p_de) + interval '1 month - 1 day')::date then
    v_ant_de := (p_de - interval '1 month')::date;
  end if;

  with vis as (
    select b.id, b.name, coalesce(c.percentual, 0) as pct
    from public.barbers b
    left join public.comissoes c on c.barber_id = b.id
    where b.business_id = p_business and (v_dono or private.is_my_barber(b.id))
  ),
  ag as (
    select a.*, v.name as profissional, v.pct, sv.name as servico, private.fone_cliente(a.client_phone) as fone,
           (a.date + a.start_time) <= v_agora as passado,
           (a.date + a.start_time) <= v_agora and a.status = 'active' and a.presenca is null as atendido
    from public.appointments a
    join vis v on v.id = a.barber_id
    left join public.services sv on sv.id = a.service_id
    where a.date between v_ant_de and p_ate
  ),
  per as (select * from ag where date between p_de and p_ate),
  ant as (select * from ag where date between v_ant_de and v_ant_ate),
  -- Primeira visita de cada cliente (todo o histórico visível), para contar os novos do período
  primeira as (
    select private.fone_cliente(a.client_phone) as fone, min(a.date) as dia
    from public.appointments a join vis v on v.id = a.barber_id
    where a.status = 'active' and a.presenca is null and (a.date + a.start_time) <= v_agora
      and private.fone_cliente(a.client_phone) is not null
    group by 1
  )
  select jsonb_build_object(
    'de', p_de, 'ate', p_ate, 'dono', v_dono,
    'profissionais_visiveis', (select count(*) from vis),
    'total', (
      select jsonb_build_object(
        'faturamento', coalesce(sum(preco) filter (where atendido), 0),
        'atendimentos', count(*) filter (where atendido),
        'faltas', count(*) filter (where presenca = 'faltou'),
        'cancelamentos', count(*) filter (where status = 'cancelled'),
        'comissao', coalesce(round(sum(preco * pct / 100) filter (where atendido), 2), 0),
        'clientes', count(distinct fone) filter (where atendido),
        'clientes_novos', (select count(*) from primeira p where p.dia between p_de and p_ate),
        'marcado_a_receber', coalesce(sum(preco) filter (where not passado and status = 'active'), 0),
        'marcados', count(*) filter (where not passado and status = 'active')
      ) from per
    ),
    'anterior', (
      select jsonb_build_object(
        'de', v_ant_de, 'ate', v_ant_ate,
        'faturamento', coalesce(sum(preco) filter (where atendido), 0),
        'atendimentos', count(*) filter (where atendido)
      ) from ant
    ),
    'por_profissional', coalesce((
      select jsonb_agg(x order by (x->>'faturamento')::numeric desc, x->>'nome') from (
        select jsonb_build_object(
          'barber_id', v.id, 'nome', v.name, 'percentual', v.pct,
          'atendimentos', count(p.id) filter (where p.atendido),
          'faturamento', coalesce(sum(p.preco) filter (where p.atendido), 0),
          'faltas', count(p.id) filter (where p.presenca = 'faltou'),
          'comissao', coalesce(round(sum(p.preco * v.pct / 100) filter (where p.atendido), 2), 0)
        ) as x
        from vis v left join per p on p.barber_id = v.id
        group by v.id, v.name, v.pct
      ) y
    ), '[]'::jsonb),
    'por_servico', coalesce((
      select jsonb_agg(jsonb_build_object('nome', servico, 'atendimentos', n, 'faturamento', f) order by f desc, n desc)
      from (
        -- Com vários serviços, cada um conta um atendimento e o valor é dividido pelo peso do preço de cada um
        select coalesce(x.nome, 'Sem serviço') as servico, count(*) as n, coalesce(round(sum(per.preco * x.peso), 2), 0) as f
        from per
        left join lateral (
          select s.name as nome,
                 case when sum(s.price) over () > 0 then s.price / sum(s.price) over () else 1.0 / count(*) over () end as peso
          from private.servicos_do_agendamento(per.service_id, per.extras) u join public.services s on s.id = u.id
        ) x on true
        where atendido group by 1
      ) s
    ), '[]'::jsonb),
    'por_dia', coalesce((
      select jsonb_agg(jsonb_build_object('dia', d::date,
               'faturamento', coalesce((select sum(preco) from per where per.date = d::date and atendido), 0),
               'atendimentos', (select count(*) from per where per.date = d::date and atendido))
             order by d)
      from generate_series(p_de, p_ate, interval '1 day') d
    ), '[]'::jsonb)
  ) into r;

  return r;
end;
$function$;
