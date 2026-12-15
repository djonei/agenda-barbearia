-- Avisos e remarcação
--  * Cada agendamento ganha um token secreto: o link do cliente (ver, cancelar, remarcar), inclusive sem login.
--  * Regras de horário do cliente numa função única (usada no agendamento logado e na remarcação pelo link).
--  * Inscrições de notificação push da equipe e gatilho que chama a função "avisar-equipe"
--    quando o cliente agenda, cancela ou remarca.
--  * Agenda do painel em tempo real (publicação do Realtime).

create extension if not exists pg_net;

-- ---------- Token do cliente ----------
alter table public.appointments add column if not exists token_cliente uuid not null default gen_random_uuid();
create unique index if not exists appointments_token_cliente_key on public.appointments (token_cliente);

-- ---------- Regras de horário do cliente ----------
create or replace function private.validar_horario_cliente(p_barber uuid, p_service uuid, p_date date, p_start time)
returns time language plpgsql stable security definer set search_path = '' as $$
declare
  v_now timestamp := (now() at time zone 'America/Sao_Paulo');
  v_duration int;
  v_end time;
  v_sched public.barber_schedules%rowtype;
  v_fits boolean := false;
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
  -- Mesma antecedência do site (1 hora), com 15 minutos de folga para quem demora a confirmar
  if p_date + p_start < v_now + interval '45 minutes' or p_date > (v_now::date + 30) then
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
$$;

create or replace function private.appointments_cliente_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Funções internas (security definer) e a equipe passam direto
  if current_user not in ('authenticated', 'anon') or private.pode_gerenciar_agenda(new.barber_id) then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- Pela tabela, o cliente só cancela; remarcar é pelo link (remarcar_por_token)
    if (new.barber_id, new.client_id, new.client_name, new.client_phone, new.service_id, new.date,
        new.start_time, new.end_time, new.created_by, new.created_at, new.token_cliente)
       is distinct from
       (old.barber_id, old.client_id, old.client_name, old.client_phone, old.service_id, old.date,
        old.start_time, old.end_time, old.created_by, old.created_at, old.token_cliente)
       or (new.status = 'active' and old.status <> 'active') then
      raise exception 'sem_permissao' using errcode = '42501';
    end if;
    if new.status = 'cancelled' and old.status = 'active' then
      new.cancelled_by := 'client';
    end if;
    return new;
  end if;

  if new.status <> 'active' then
    raise exception 'horario_invalido';
  end if;
  if new.end_time <> private.validar_horario_cliente(new.barber_id, new.service_id, new.date, new.start_time) then
    raise exception 'horario_invalido';
  end if;
  new.token_cliente := gen_random_uuid();
  return new;
end;
$$;

-- ---------- Link do cliente ----------
create or replace function public.agendamento_por_token(p_token uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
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
      and a.date + a.start_time >= (now() at time zone 'America/Sao_Paulo') + interval '1 hour'
  )
  from public.appointments a
  join public.barbers b on b.id = a.barber_id
  join public.businesses biz on biz.id = b.business_id
  left join public.services s on s.id = a.service_id
  left join public.clients c on c.id = a.client_id
  where a.token_cliente = p_token;
$$;

create or replace function public.cancelar_por_token(p_token uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.appointments%rowtype;
begin
  select * into v from public.appointments where token_cliente = p_token for update;
  if not found or v.status <> 'active'
     or v.date + v.start_time < (now() at time zone 'America/Sao_Paulo') + interval '1 hour' then
    raise exception 'nao_pode_alterar';
  end if;
  update public.appointments set status = 'cancelled', cancelled_by = 'client' where id = v.id;
end;
$$;

create or replace function public.remarcar_por_token(p_token uuid, p_date date, p_start time)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.appointments%rowtype; v_end time;
begin
  select * into v from public.appointments where token_cliente = p_token for update;
  if not found or v.status <> 'active'
     or v.date + v.start_time < (now() at time zone 'America/Sao_Paulo') + interval '1 hour' then
    raise exception 'nao_pode_alterar';
  end if;
  v_end := private.validar_horario_cliente(v.barber_id, v.service_id, p_date, p_start);
  perform set_config('app.ator', 'cliente', true);
  update public.appointments set date = p_date, start_time = p_start, end_time = v_end where id = v.id;
end;
$$;

revoke all on function public.agendamento_por_token(uuid) from public;
revoke all on function public.cancelar_por_token(uuid) from public;
revoke all on function public.remarcar_por_token(uuid, date, time) from public;
grant execute on function public.agendamento_por_token(uuid) to anon, authenticated;
grant execute on function public.cancelar_por_token(uuid) to anon, authenticated;
grant execute on function public.remarcar_por_token(uuid, date, time) to anon, authenticated;

-- Agendamento sem login devolve o token (link do cliente) em vez do id
create or replace function public.book_as_guest(p_barber uuid, p_service uuid, p_date date, p_start time without time zone, p_name text, p_phone text)
 returns uuid language plpgsql security definer set search_path to '' as $function$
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

  v_end := private.validar_horario_cliente(p_barber, p_service, p_date, p_start);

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
    (barber_id, client_id, client_name, client_phone, service_id, date, start_time, end_time, status, created_by)
  values
    (p_barber, null, v_name, v_phone, p_service, p_date, p_start, v_end, 'active', 'client')
  returning token_cliente into v_token;

  return v_token;
end;
$function$;

-- ---------- Notificações push da equipe ----------
create table if not exists public.push_inscricoes (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  email text not null,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  criado_em timestamptz not null default now(),
  unique (business_id, endpoint)
);
alter table public.push_inscricoes enable row level security;

drop policy if exists push_proprias on public.push_inscricoes;
create policy push_proprias on public.push_inscricoes for all to authenticated
  using (email = lower((select auth.jwt()) ->> 'email') and (select private.is_staff_of(business_id)))
  with check (email = lower((select auth.jwt()) ->> 'email') and (select private.is_staff_of(business_id)));

create table if not exists private.config_push (chave text primary key, valor text not null);

-- Dados do aviso para a função "avisar-equipe" (só o service_role executa)
create or replace function public.dados_aviso_equipe(p_appointment uuid, p_segredo text)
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
$$;

create or replace function public.remover_inscricoes_push(p_ids uuid[], p_segredo text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_segredo is distinct from (select valor from private.config_push where chave = 'segredo') then
    raise exception 'sem_permissao';
  end if;
  delete from public.push_inscricoes where id = any(p_ids);
end;
$$;

revoke all on function public.dados_aviso_equipe(uuid, text) from public, anon, authenticated;
revoke all on function public.remover_inscricoes_push(uuid[], text) from public, anon, authenticated;
grant execute on function public.dados_aviso_equipe(uuid, text) to service_role;
grant execute on function public.remover_inscricoes_push(uuid[], text) to service_role;

-- Gatilho: chama a função de aviso quando o cliente agenda, cancela ou remarca. Nunca impede a gravação.
create or replace function private.avisar_equipe()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_evento text;
begin
  if tg_op = 'INSERT' and new.created_by = 'client' and new.status = 'active' then
    v_evento := 'novo';
  elsif tg_op = 'UPDATE' and old.status = 'active' and new.status = 'cancelled' and new.cancelled_by = 'client' then
    v_evento := 'cancelado';
  elsif tg_op = 'UPDATE' and new.status = 'active' and old.status = 'active'
        and (new.date, new.start_time) is distinct from (old.date, old.start_time)
        and current_setting('app.ator', true) = 'cliente' then
    v_evento := 'remarcado';
  end if;
  if v_evento is null then
    return null;
  end if;
  begin
    perform net.http_post(
      url := 'https://ofmfgrwtrpuoihajenia.supabase.co/functions/v1/avisar-equipe',
      body := jsonb_build_object('id', new.id, 'evento', v_evento),
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'x-segredo', (select valor from private.config_push where chave = 'segredo'))
    );
  exception when others then
    null; -- aviso é melhor esforço: o agendamento nunca falha por causa dele
  end;
  return null;
end;
$$;

drop trigger if exists avisar_equipe on public.appointments;
create trigger avisar_equipe after insert or update on public.appointments
  for each row execute function private.avisar_equipe();

-- ---------- Agenda em tempo real ----------
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'appointments') then
    alter publication supabase_realtime add table public.appointments;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'blocked_slots') then
    alter publication supabase_realtime add table public.blocked_slots;
  end if;
end $$;
