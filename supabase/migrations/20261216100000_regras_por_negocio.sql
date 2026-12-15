-- Regras de agendamento por negócio (antes fixas para todos): antecedência mínima, até quantos dias à
-- frente o site aceita agendamento e até quantas horas antes o cliente pode cancelar ou remarcar sozinho.
-- Os padrões são as regras de antes (1 hora, 30 dias, 1 hora). Só o dono altera (política de businesses).

alter table public.businesses
  add column if not exists antecedencia_minutos int not null default 60 check (antecedencia_minutos between 0 and 10080),
  add column if not exists janela_dias int not null default 30 check (janela_dias between 1 and 365),
  add column if not exists cancelar_ate_horas int not null default 1 check (cancelar_ate_horas between 0 and 168);

grant update (antecedencia_minutos, janela_dias, cancelar_ate_horas) on public.businesses to authenticated;

create or replace function private.regras_do_profissional(p_barber uuid)
returns table(antecedencia_minutos int, janela_dias int, cancelar_ate_horas int)
language sql stable security definer set search_path = '' as $$
  select coalesce(biz.antecedencia_minutos, 60), coalesce(biz.janela_dias, 30), coalesce(biz.cancelar_ate_horas, 1)
  from public.barbers b join public.businesses biz on biz.id = b.business_id
  where b.id = p_barber;
$$;

create or replace function private.validar_horario_cliente(p_barber uuid, p_service uuid, p_date date, p_start time without time zone)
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
  select s.duration_minutes into v_duration
  from public.services s
  where s.id = p_service and s.barber_id = p_barber and s.active;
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

create or replace function public.cancelar_por_token(p_token uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v public.appointments%rowtype;
begin
  select * into v from public.appointments where token_cliente = p_token for update;
  if not found or v.status <> 'active'
     or v.date + v.start_time < (now() at time zone 'America/Sao_Paulo') + make_interval(hours => (select r.cancelar_ate_horas from private.regras_do_profissional(v.barber_id) r)) then
    raise exception 'nao_pode_alterar';
  end if;
  update public.appointments set status = 'cancelled', cancelled_by = 'client' where id = v.id;
end;
$function$;

create or replace function public.remarcar_por_token(p_token uuid, p_date date, p_start time without time zone)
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
  v_end := private.validar_horario_cliente(v.barber_id, v.service_id, p_date, p_start);
  perform set_config('app.ator', 'cliente', true);
  update public.appointments set date = p_date, start_time = p_start, end_time = v_end where id = v.id;
end;
$function$;

create or replace function public.agendamento_por_token(p_token uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'negocio', biz.slug,
    'negocio_nome', biz.name,
    'profissional', jsonb_build_object('id', b.id, 'nome', b.name, 'slug', b.slug),
    'servico', jsonb_build_object('id', s.id, 'nome', s.name, 'duracao', s.duration_minutes, 'preco', s.price),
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

create or replace function private.appointments_cliente_guard()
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
    if (new.barber_id, new.client_id, new.client_name, new.client_phone, new.service_id, new.date,
        new.start_time, new.end_time, new.created_by, new.created_at, new.token_cliente, new.presenca)
       is distinct from
       (old.barber_id, old.client_id, old.client_name, old.client_phone, old.service_id, old.date,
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
  if new.end_time <> private.validar_horario_cliente(new.barber_id, new.service_id, new.date, new.start_time) then
    raise exception 'horario_invalido';
  end if;
  new.token_cliente := gen_random_uuid();
  return new;
end;
$function$;
