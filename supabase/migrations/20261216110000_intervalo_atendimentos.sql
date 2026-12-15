-- Intervalo entre atendimentos (limpeza, esterilização, preparo): minutos de folga depois de cada
-- atendimento, definidos no serviço do catálogo. O agendamento guarda até quando ocupa a agenda
-- (fim_ocupado = fim + intervalo); a regra de não sobrepor horários e os horários ocupados do site
-- passam a usar esse fim. O horário que o cliente vê continua sendo o do atendimento (end_time).

alter table public.catalogo_servicos
  add column if not exists intervalo_minutos int not null default 0 check (intervalo_minutos between 0 and 120);
alter table public.services
  add column if not exists intervalo_minutos int not null default 0;

create or replace function private.services_do_catalogo()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_biz uuid;
  c public.catalogo_servicos%rowtype;
  v_dono boolean;
begin
  select business_id into v_biz from public.barbers where id = new.barber_id;
  v_dono := current_user not in ('authenticated', 'anon') or private.is_owner_of(v_biz);

  if tg_op = 'UPDATE' and not v_dono and new.catalogo_id <> old.catalogo_id then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;

  if new.catalogo_id is null then
    -- Inserção pelo nome (cadastro de negócio, novo profissional copiando outro): usa ou cria o item do catálogo
    select * into c from public.catalogo_servicos
    where business_id = v_biz and lower(btrim(name)) = lower(btrim(new.name));
    if not found then
      if not v_dono then
        raise exception 'so_dono_cria_servico' using errcode = '42501';
      end if;
      insert into public.catalogo_servicos (business_id, name, duration_minutes, price,
        position)
      values (v_biz, btrim(new.name), new.duration_minutes, new.price,
        coalesce((select max(position) + 1 from public.catalogo_servicos where business_id = v_biz), 1))
      returning * into c;
    else
      new.preco_proprio := new.price is distinct from c.price;
      new.duracao_propria := new.duration_minutes is distinct from c.duration_minutes;
    end if;
    new.catalogo_id := c.id;
    if tg_op = 'INSERT' then new.oferece := coalesce(new.active, true); end if;
  else
    select * into c from public.catalogo_servicos where id = new.catalogo_id;
  end if;

  if c.business_id is distinct from v_biz then
    raise exception 'servico_de_outro_negocio' using errcode = '22023';
  end if;

  new.name := c.name;
  if not new.preco_proprio or new.price is null then new.price := c.price; new.preco_proprio := false; end if;
  if not new.duracao_propria or new.duration_minutes is null then
    new.duration_minutes := c.duration_minutes; new.duracao_propria := false;
  end if;
  new.active := new.oferece and c.active;
  new.intervalo_minutos := coalesce(c.intervalo_minutos, 0);
  return new;
end;
$function$;

drop trigger if exists catalogo_propagar on public.catalogo_servicos;
create trigger catalogo_propagar
after update of name, duration_minutes, price, active, intervalo_minutos on public.catalogo_servicos
for each row execute function private.catalogo_propagar();

-- ---------- Fim ocupado no agendamento ----------
alter table public.appointments add column if not exists fim_ocupado time;

create or replace function private.appointments_fim_ocupado()
returns trigger language plpgsql set search_path = '' as $$
declare v_int int;
begin
  -- Recalcula ao criar, ao mudar o horário ou o serviço; senão mantém o intervalo de quando foi marcado
  if tg_op = 'INSERT' or (new.service_id, new.start_time, new.end_time) is distinct from (old.service_id, old.start_time, old.end_time)
     or new.fim_ocupado is null then
    v_int := coalesce((select s.intervalo_minutos from public.services s where s.id = new.service_id), 0);
    -- Não passa da meia-noite
    new.fim_ocupado := case
      when extract(epoch from new.end_time) + v_int * 60 >= 86400 then time '23:59:59'
      else new.end_time + make_interval(mins => v_int) end;
  elsif current_user in ('authenticated', 'anon') then
    new.fim_ocupado := old.fim_ocupado; -- pelo app não se altera à mão
  end if;
  return new;
end;
$$;

drop trigger if exists appointments_fim_ocupado on public.appointments;
create trigger appointments_fim_ocupado before insert or update on public.appointments
  for each row execute function private.appointments_fim_ocupado();

update public.appointments set fim_ocupado = end_time where fim_ocupado is null;
alter table public.appointments alter column fim_ocupado set not null;

alter table public.appointments drop constraint appointments_no_overlap;
alter table public.appointments add constraint appointments_no_overlap
  exclude using gist (barber_id with =, tsrange(date + start_time, date + fim_ocupado) with &&)
  where (status = 'active' and presenca is null);

create or replace function public.get_busy_ranges(p_barber uuid, p_date date)
 RETURNS TABLE(start_time time without time zone, end_time time without time zone)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select a.start_time, coalesce(a.fim_ocupado, a.end_time) from public.appointments a
  where a.barber_id = p_barber and a.date = p_date and a.status = 'active' and a.presenca is null;
$function$;
