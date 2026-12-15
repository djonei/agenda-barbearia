-- Agendamento feito por cliente logado (insert direto na tabela) passa pelas mesmas regras do
-- agendamento sem login (book_as_guest): duração do serviço, expediente, antecedência mínima,
-- até 30 dias e nada por cima de ausência. Cliente só pode cancelar o próprio agendamento,
-- não remarcar por update. A equipe (dono, o próprio profissional ou quem gerencia a agenda) não passa por isto.

-- A tabela de ausências não é legível por clientes; a checagem usa esta função com acesso próprio.
create or replace function private.tem_ausencia(p_barber uuid, p_date date, p_start time, p_end time)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.blocked_slots bl
    where bl.barber_id = p_barber and bl.date = p_date
      and (bl.all_day or (bl.start_time < p_end and bl.end_time > p_start))
  );
$$;

create or replace function private.appointments_cliente_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_now timestamp := (now() at time zone 'America/Sao_Paulo');
  v_duration int;
  v_sched public.barber_schedules%rowtype;
  v_fits boolean := false;
begin
  -- Funções internas (security definer) e a equipe passam direto
  if current_user not in ('authenticated', 'anon') or private.pode_gerenciar_agenda(new.barber_id) then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- Cliente só cancela: nada além do status (e de quem cancelou) pode mudar
    if (new.barber_id, new.client_id, new.client_name, new.client_phone, new.service_id, new.date,
        new.start_time, new.end_time, new.created_by, new.created_at)
       is distinct from
       (old.barber_id, old.client_id, old.client_name, old.client_phone, old.service_id, old.date,
        old.start_time, old.end_time, old.created_by, old.created_at)
       or (new.status = 'active' and old.status <> 'active') then
      raise exception 'sem_permissao' using errcode = '42501';
    end if;
    if new.status = 'cancelled' and old.status = 'active' then
      new.cancelled_by := 'client';
    end if;
    return new;
  end if;

  -- INSERT de cliente
  if new.status <> 'active' then
    raise exception 'horario_invalido';
  end if;

  select s.duration_minutes into v_duration
  from public.services s
  where s.id = new.service_id and s.barber_id = new.barber_id and s.active;
  if v_duration is null or new.end_time <> new.start_time + make_interval(mins => v_duration)
     or new.end_time <= new.start_time then
    raise exception 'horario_invalido';
  end if;

  -- Mesma antecedência do site (1 hora), com 15 minutos de folga para quem demora a confirmar
  if new.date + new.start_time < v_now + interval '45 minutes'
     or new.date > (v_now::date + 30) then
    raise exception 'horario_invalido';
  end if;

  select * into v_sched
  from public.barber_schedules
  where barber_id = new.barber_id and day_of_week = extract(dow from new.date)::int and active
  limit 1;
  if not found then
    raise exception 'horario_invalido';
  end if;
  if v_sched.morning_active and new.start_time >= v_sched.morning_start and new.end_time <= v_sched.morning_end then
    v_fits := true;
  elsif v_sched.afternoon_active and new.start_time >= v_sched.afternoon_start and new.end_time <= v_sched.afternoon_end then
    v_fits := true;
  elsif not coalesce(v_sched.morning_active, false) and not coalesce(v_sched.afternoon_active, false)
        and new.start_time >= v_sched.start_time and new.end_time <= v_sched.end_time then
    v_fits := true;
  end if;
  if not v_fits then
    raise exception 'horario_invalido';
  end if;

  if private.tem_ausencia(new.barber_id, new.date, new.start_time, new.end_time) then
    raise exception 'horario_ocupado';
  end if;

  return new;
end;
$$;

drop trigger if exists appointments_cliente_guard on public.appointments;
create trigger appointments_cliente_guard before insert or update on public.appointments
  for each row execute function private.appointments_cliente_guard();
