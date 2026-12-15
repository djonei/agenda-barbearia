-- Presença: depois do horário, a equipe marca se o cliente foi atendido ou faltou.
-- Coluna à parte (o status continua ativo/cancelado), para não mexer nas regras de horário ocupado.
alter table public.appointments
  add column presenca text check (presenca in ('atendido', 'faltou')),
  add column presenca_em timestamptz;

create index appointments_presenca on public.appointments (barber_id, date) where presenca is not null;

create or replace function private.appointments_presenca()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Remarcou ou cancelou: a marcação anterior deixa de valer
  if new.status <> 'active' or (new.date, new.start_time, new.barber_id) is distinct from (old.date, old.start_time, old.barber_id) then
    if new.presenca is not distinct from old.presenca then
      new.presenca := null;
    end if;
  end if;

  if new.presenca is distinct from old.presenca then
    if new.presenca is null then
      new.presenca_em := null;
    else
      if new.status <> 'active' then
        raise exception 'presenca_cancelado' using errcode = '22023';
      end if;
      if new.date + new.start_time > (now() at time zone 'America/Sao_Paulo') then
        raise exception 'presenca_futuro' using errcode = '22023';
      end if;
      new.presenca_em := now();
    end if;
  end if;
  return new;
end;
$$;

create trigger appointments_presenca
before update on public.appointments
for each row execute function private.appointments_presenca();

-- Cliente não marca presença (pela tabela ele só cancela)
create or replace function private.appointments_cliente_guard()
returns trigger language plpgsql set search_path to '' as $function$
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
