-- Acesso à agenda por profissional + fechamento das permissões da equipe no banco.
--
-- business_staff.agenda_access (o dono define na página do profissional):
--   'propria'           só a própria agenda (padrão)
--   'ver_equipe'        vê a agenda da equipe, sem telefone dos clientes e sem alterar nada dos colegas
--   'gerenciar_equipe'  marca, remarca, cancela e lança ausência para qualquer profissional
-- O dono do negócio sempre gerencia tudo.
--
-- Além disso:
--   * horários, foto e serviços: só o dono ou o próprio profissional;
--   * nome, ativo/inativo e vínculo de login do profissional: só o dono;
--   * dados do negócio: só o dono, e nunca os campos de plano (status, limite, validade, domínio, endereço).

alter table public.business_staff
  add column if not exists agenda_access text not null default 'propria'
  check (agenda_access in ('propria', 'ver_equipe', 'gerenciar_equipe'));

-- O profissional (barbers) ligado ao login de quem chama
create or replace function private.is_my_barber(p_barber uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.barbers b
    join public.business_staff s on s.id = b.staff_id
    where b.id = p_barber
      and s.email = lower((select auth.jwt()) ->> 'email')
  );
$$;

-- Dono do negócio ou o próprio profissional: horários, foto, serviços
create or replace function private.pode_editar_profissional(p_barber uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_my_barber(p_barber)
      or exists (
        select 1 from public.barbers b
        join public.business_staff s on s.business_id = b.business_id
        where b.id = p_barber and s.role = 'owner'
          and s.email = lower((select auth.jwt()) ->> 'email')
      );
$$;

-- Dono, o próprio profissional ou quem gerencia a agenda da equipe: agendamentos e ausências
create or replace function private.pode_gerenciar_agenda(p_barber uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_my_barber(p_barber)
      or exists (
        select 1 from public.barbers b
        join public.business_staff s on s.business_id = b.business_id
        where b.id = p_barber
          and (s.role = 'owner' or s.agenda_access = 'gerenciar_equipe')
          and s.email = lower((select auth.jwt()) ->> 'email')
      );
$$;

-- Agendamentos
drop policy if exists appointments_read on public.appointments;
create policy appointments_read on public.appointments for select
  using (client_id = (select auth.uid()) or (select private.pode_gerenciar_agenda(barber_id)));

drop policy if exists appointments_update on public.appointments;
create policy appointments_update on public.appointments for update to authenticated
  using (client_id = (select auth.uid()) or (select private.pode_gerenciar_agenda(barber_id)))
  with check (client_id = (select auth.uid()) or (select private.pode_gerenciar_agenda(barber_id)));

drop policy if exists appointments_staff_insert on public.appointments;
create policy appointments_staff_insert on public.appointments for insert to authenticated
  with check ((select private.pode_gerenciar_agenda(barber_id)));

drop policy if exists appointments_staff_delete on public.appointments;
create policy appointments_staff_delete on public.appointments for delete to authenticated
  using ((select private.pode_gerenciar_agenda(barber_id)));

-- Dados de login dos clientes: só de agendamentos que a pessoa gerencia
drop policy if exists clients_read on public.clients;
create policy clients_read on public.clients for select
  using (
    id = (select auth.uid())
    or exists (
      select 1 from public.appointments a
      where a.client_id = clients.id and (select private.pode_gerenciar_agenda(a.barber_id))
    )
  );

-- Ausências
drop policy if exists blocked_staff_write on public.blocked_slots;
create policy blocked_staff_write on public.blocked_slots for all
  using ((select private.pode_gerenciar_agenda(barber_id)))
  with check ((select private.pode_gerenciar_agenda(barber_id)));

-- Horários de atendimento
drop policy if exists schedules_staff_write on public.barber_schedules;
create policy schedules_staff_write on public.barber_schedules for all
  using ((select private.pode_editar_profissional(barber_id)))
  with check ((select private.pode_editar_profissional(barber_id)));

-- Serviços
drop policy if exists services_staff_write on public.services;
create policy services_staff_write on public.services for all
  using ((select private.pode_editar_profissional(barber_id)))
  with check ((select private.pode_editar_profissional(barber_id)));

-- Profissionais: o próprio só troca a foto; o resto é do dono
drop policy if exists barbers_staff_update on public.barbers;
create policy barbers_staff_update on public.barbers for update
  using ((select private.pode_editar_profissional(id)))
  with check ((select private.pode_editar_profissional(id)));

create or replace function private.barbers_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  -- Só vale para chamadas diretas do app; funções internas (security definer) passam direto.
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.business_id is distinct from old.business_id then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if not private.is_owner_of(old.business_id)
     and (new.name, new.slug, new.staff_id, new.active, new.created_at)
         is distinct from (old.name, old.slug, old.staff_id, old.active, old.created_at) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists barbers_guard on public.barbers;
create trigger barbers_guard before update on public.barbers
  for each row execute function private.barbers_guard();

-- Negócio: só o dono altera, e só os campos do site
drop policy if exists businesses_owner_update on public.businesses;
create policy businesses_owner_update on public.businesses for update
  using ((select private.is_owner_of(id)))
  with check ((select private.is_owner_of(id)));

revoke update on public.businesses from anon, authenticated;
grant update (
  name, tagline, description, logo_url, background_url, theme, primary_color, accent_color,
  staff_label, staff_label_plural, address, neighborhood, city, phone, whatsapp, instagram, maps_url,
  logo_variant, booking_guest, booking_account
) on public.businesses to authenticated;

-- Agenda da equipe só para consulta (nível 'ver_equipe'): agendamentos dos colegas, sem telefone nem conta do cliente.
create or replace function public.agenda_da_equipe(p_business uuid, p_de date, p_ate date)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(
    to_jsonb(a) - 'client_phone' - 'client_id'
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
$$;

revoke all on function public.agenda_da_equipe(uuid, date, date) from public, anon;
grant execute on function public.agenda_da_equipe(uuid, date, date) to authenticated;

-- Memberships agora informam o nível de acesso à agenda
drop function if exists public.my_staff_memberships();
create function public.my_staff_memberships()
returns table(business_id uuid, business_slug text, role text, barber_id uuid, agenda_access text)
language sql stable security definer set search_path = '' as $$
  select s.business_id, biz.slug, s.role,
         (select b.id from public.barbers b where b.staff_id = s.id limit 1),
         s.agenda_access
  from public.business_staff s
  join public.businesses biz on biz.id = s.business_id
  where s.email = lower((select auth.jwt()) ->> 'email');
$$;

revoke all on function public.my_staff_memberships() from public, anon;
grant execute on function public.my_staff_memberships() to authenticated;
