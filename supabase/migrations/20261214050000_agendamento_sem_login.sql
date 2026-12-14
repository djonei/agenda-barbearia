-- Agendamento sem login: o cliente informa só nome e telefone.
-- Cada negócio escolhe no painel como o cliente confirma o horário:
--   booking_guest   = nome e telefone (padrão)
--   booking_account = conta Google ou e-mail e senha
-- Pelo menos uma das duas fica sempre ligada.

alter table public.businesses
  add column if not exists booking_guest boolean not null default true,
  add column if not exists booking_account boolean not null default false;

alter table public.businesses
  drop constraint if exists businesses_booking_mode;
alter table public.businesses
  add constraint businesses_booking_mode check (booking_guest or booking_account);

-- Agendamento feito por visitante (sem conta). Valida tudo no servidor:
-- negócio ativo e com a opção ligada, serviço do profissional, horário dentro
-- do expediente, sem bloqueio, com 1 hora de antecedência e até 30 dias.
-- Limites contra abuso: 3 horários futuros por telefone e 15 agendamentos de
-- visitantes a cada 10 minutos por negócio. Sobreposição: a constraint
-- appointments_no_overlap devolve o erro 23P01.
create or replace function public.book_as_guest(
  p_barber uuid,
  p_service uuid,
  p_date date,
  p_start time,
  p_name text,
  p_phone text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business uuid;
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone text;
  v_duration int;
  v_end time;
  v_now timestamp := (now() at time zone 'America/Sao_Paulo');
  v_sched public.barber_schedules%rowtype;
  v_fits boolean := false;
  v_id uuid;
begin
  -- Negócio ativo, opção ligada, profissional ativo
  select b.business_id into v_business
  from public.barbers b
  join public.businesses biz on biz.id = b.business_id
  where b.id = p_barber and b.active and biz.status = 'active' and biz.booking_guest;
  if v_business is null then
    raise exception 'agendamento_indisponivel';
  end if;

  -- Nome e telefone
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

  -- Serviço do profissional
  select s.duration_minutes into v_duration
  from public.services s
  where s.id = p_service and s.barber_id = p_barber and s.active;
  if v_duration is null then
    raise exception 'servico_invalido';
  end if;
  if p_start + make_interval(mins => v_duration) <= p_start then
    raise exception 'horario_invalido'; -- passaria da meia-noite
  end if;
  v_end := p_start + make_interval(mins => v_duration);

  -- Antecedência e limite de dias
  if p_date + p_start < v_now + interval '1 hour'
     or p_date > (v_now::date + 30) then
    raise exception 'horario_invalido';
  end if;

  -- Dentro do expediente do dia
  select * into v_sched
  from public.barber_schedules
  where barber_id = p_barber and day_of_week = extract(dow from p_date)::int and active
  limit 1;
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

  -- Bloqueios
  if exists (
    select 1 from public.blocked_slots bl
    where bl.barber_id = p_barber and bl.date = p_date
      and (bl.all_day or (bl.start_time < v_end and bl.end_time > p_start))
  ) then
    raise exception 'horario_ocupado';
  end if;

  -- Limites contra abuso
  if (
    select count(*) from public.appointments a
    join public.barbers b on b.id = a.barber_id
    where b.business_id = v_business and a.status = 'active'
      and a.date >= v_now::date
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
    (barber_id, client_id, client_name, client_phone, service_id, date, start_time, end_time, status, created_by)
  values
    (p_barber, null, v_name, v_phone, p_service, p_date, p_start, v_end, 'active', 'client')
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.book_as_guest(uuid, uuid, date, time, text, text) from public;
grant execute on function public.book_as_guest(uuid, uuid, date, time, text, text) to anon, authenticated;
