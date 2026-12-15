-- Falta libera o horário: cliente que faltou não ocupa a agenda, então dá para encaixar outro no lugar.
alter table public.appointments drop constraint appointments_no_overlap;
alter table public.appointments add constraint appointments_no_overlap
  exclude using gist (barber_id with =, tsrange(date + start_time, date + end_time) with &&)
  where (status = 'active' and presenca is null);

create or replace function public.get_busy_ranges(p_barber uuid, p_date date)
returns table(start_time time without time zone, end_time time without time zone)
language sql stable security definer set search_path to '' as $function$
  select a.start_time, a.end_time from public.appointments a
  where a.barber_id = p_barber and a.date = p_date and a.status = 'active' and a.presenca is null;
$function$;

-- Agenda dos colegas (só consulta): sem telefone e sem o código do link do cliente
create or replace function public.agenda_da_equipe(p_business uuid, p_de date, p_ate date)
returns jsonb language sql stable security definer set search_path to '' as $function$
  select coalesce(jsonb_agg(
    to_jsonb(a) - 'client_phone' - 'client_id' - 'token_cliente'
      || jsonb_build_object('client_phone', null, 'client_id', null, 'client', null, 'somente_leitura', true,
                            'service', to_jsonb(sv), 'barber', to_jsonb(b))
  ), '[]'::jsonb)
  from public.appointments a
  join public.barbers b on b.id = a.barber_id
  left join public.services sv on sv.id = a.service_id
  where b.business_id = p_business
    and a.date between p_de and p_ate
    and (p_ate - p_de) <= 31
    and not private.pode_gerenciar_agenda(a.barber_id)
    and exists (
      select 1 from public.business_staff s
      where s.business_id = p_business
        and s.email = lower((select auth.jwt()) ->> 'email')
        and s.agenda_access = 'ver_equipe'
    );
$function$;
