-- Ausências deixam de ser legíveis publicamente.
-- O site de agendamento só precisa dos horários ocupados: recebe-os por get_blocked_ranges,
-- sem motivo nem identificador. A tabela fica legível apenas para a equipe do negócio.

create or replace function public.get_blocked_ranges(p_barber uuid, p_date date)
returns table(start_time time, end_time time)
language sql stable security definer set search_path = '' as $$
  select b.start_time, b.end_time
  from public.blocked_slots b
  where b.barber_id = p_barber and b.date = p_date;
$$;

revoke all on function public.get_blocked_ranges(uuid, date) from public;
grant execute on function public.get_blocked_ranges(uuid, date) to anon, authenticated;

drop policy if exists blocked_public_read on public.blocked_slots;
drop policy if exists blocked_staff_read on public.blocked_slots;
create policy blocked_staff_read on public.blocked_slots for select to authenticated
  using ((select private.is_staff_of_barber(barber_id)));
