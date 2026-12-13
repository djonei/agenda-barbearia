-- Gestão da equipe pelo próprio negócio (tela "Equipe" do painel).

-- Profissional desativado some do site, mas mantém o histórico de agendamentos.
alter table public.barbers add column if not exists active boolean not null default true;

create or replace function private.is_owner_of(p_business uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.business_staff s
    where s.business_id = p_business and s.role = 'owner'
      and s.email = lower((select auth.jwt()) ->> 'email')
  );
$$;
revoke all on function private.is_owner_of(uuid) from public;
grant execute on function private.is_owner_of(uuid) to anon, authenticated;

-- Só o dono cria ou exclui profissionais; a equipe continua podendo editar (foto, horários).
drop policy if exists barbers_staff_insert on public.barbers;
drop policy if exists barbers_staff_delete on public.barbers;
create policy barbers_owner_insert on public.barbers for insert
  with check ((select private.is_owner_of(business_id)));
create policy barbers_owner_delete on public.barbers for delete
  using ((select private.is_owner_of(business_id)));

-- Dono gerencia quem tem acesso ao painel.
create policy staff_owner_read on public.business_staff for select to authenticated
  using ((select private.is_owner_of(business_id)));
create policy staff_owner_insert on public.business_staff for insert to authenticated
  with check ((select private.is_owner_of(business_id)));
create policy staff_owner_update on public.business_staff for update to authenticated
  using ((select private.is_owner_of(business_id))) with check ((select private.is_owner_of(business_id)));
create policy staff_owner_delete on public.business_staff for delete to authenticated
  using ((select private.is_owner_of(business_id)) and role <> 'owner');

-- Todo profissional novo nasce com horário padrão (seg–sex 9h–12h e 13h30–19h; sáb até 17h).
create or replace function private.default_schedules()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare d int; v_end time;
begin
  for d in 1..6 loop
    v_end := case when d = 6 then time '17:00' else time '19:00' end;
    insert into public.barber_schedules (barber_id, day_of_week, start_time, end_time, slot_duration_minutes,
      active, morning_active, morning_start, morning_end, afternoon_active, afternoon_start, afternoon_end)
    values (new.id, d, time '09:00', v_end, 30, true, true, time '09:00', time '12:00', true, time '13:30', v_end);
  end loop;
  return new;
end;
$$;
create trigger barbers_default_schedules after insert on public.barbers
  for each row execute function private.default_schedules();

-- create_business deixa de inserir horários (o gatilho acima já faz isso).
create or replace function private.create_business(p jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_biz uuid;
  v_barber uuid;
  v_staff uuid;
  pro jsonb;
  svc jsonb;
begin
  insert into public.businesses (slug, name, category, tagline, description, logo_url, background_url, theme,
    primary_color, accent_color, staff_label, staff_label_plural, address, neighborhood, city, phone, whatsapp,
    instagram, maps_url, google_place_id, status, demo_expires_at)
  values (p->>'slug', p->>'name', coalesce(p->>'category','barbearia'), p->>'tagline', p->>'description',
    p->>'logo_url', p->>'background_url', coalesce(p->>'theme','dark'),
    coalesce(p->>'primary_color','#2d7a3a'), coalesce(p->>'accent_color','#3ea84e'),
    coalesce(p->>'staff_label','Profissional'), coalesce(p->>'staff_label_plural','Profissionais'),
    p->>'address', p->>'neighborhood', coalesce(p->>'city','Brusque'), p->>'phone', p->>'whatsapp',
    p->>'instagram', p->>'maps_url', p->>'google_place_id', coalesce(p->>'status','demo'),
    case when coalesce(p->>'status','demo') = 'demo'
         then coalesce((p->>'demo_expires_at')::timestamptz, now() + interval '30 days') end)
  returning id into v_biz;

  if p ? 'owner_email' then
    insert into public.business_staff (business_id, email, role)
    values (v_biz, lower(p->>'owner_email'), 'owner') returning id into v_staff;
  end if;

  for pro in select * from jsonb_array_elements(coalesce(p->'professionals', '[]'::jsonb)) loop
    insert into public.barbers (business_id, name, slug, avatar_url, staff_id)
    values (v_biz, pro->>'name', pro->>'slug', pro->>'avatar_url',
            case when coalesce((pro->>'is_owner')::boolean, false) then v_staff end)
    returning id into v_barber;

    for svc in select * from jsonb_array_elements(coalesce(pro->'services', p->'services', '[]'::jsonb)) loop
      insert into public.services (barber_id, name, duration_minutes, price)
      values (v_barber, svc->>'name', (svc->>'duration')::int, (svc->>'price')::numeric);
    end loop;
  end loop;

  return v_biz;
end;
$$;
revoke all on function private.create_business(jsonb) from public, anon, authenticated;

-- Adicionar profissional (atômico): cria o profissional, copia serviços de outro
-- profissional (opcional) e, se houver e-mail, dá acesso ao painel.
create or replace function public.add_professional(p_business uuid, p_name text, p_email text default null, p_copy_from uuid default null)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_slug text;
  v_base text;
  v_n int := 1;
  v_staff uuid;
  v_barber uuid;
begin
  if not private.is_owner_of(p_business) then
    raise exception 'Somente o dono pode adicionar profissionais' using errcode = '42501';
  end if;
  if coalesce(trim(p_name), '') = '' then
    raise exception 'Informe o nome' using errcode = '22023';
  end if;

  v_base := trim(both '-' from regexp_replace(translate(lower(trim(p_name)), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]+', '-', 'g'));
  if v_base = '' then v_base := 'profissional'; end if;
  v_slug := v_base;
  while exists (select 1 from public.barbers where business_id = p_business and slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;

  if coalesce(trim(p_email), '') <> '' then
    insert into public.business_staff (business_id, email, role)
    values (p_business, lower(trim(p_email)), 'staff')
    on conflict (business_id, email) do update set email = excluded.email
    returning id into v_staff;
  end if;

  insert into public.barbers (business_id, name, slug, staff_id)
  values (p_business, trim(p_name), v_slug, v_staff)
  returning id into v_barber;

  if p_copy_from is not null then
    insert into public.services (barber_id, name, duration_minutes, price, active)
    select v_barber, s.name, s.duration_minutes, s.price, s.active
    from public.services s
    join public.barbers b on b.id = s.barber_id
    where s.barber_id = p_copy_from and b.business_id = p_business;
  end if;

  return v_barber;
end;
$$;
revoke all on function public.add_professional(uuid, text, text, uuid) from public, anon;
grant execute on function public.add_professional(uuid, text, text, uuid) to authenticated;

-- Remover profissional: exclui se nunca teve agendamento; senão, só desativa.
create or replace function public.remove_professional(p_barber uuid)
returns text
language plpgsql security definer set search_path = ''
as $$
declare v_business uuid; v_staff uuid;
begin
  select business_id, staff_id into v_business, v_staff from public.barbers where id = p_barber;
  if v_business is null or not private.is_owner_of(v_business) then
    raise exception 'Somente o dono pode remover profissionais' using errcode = '42501';
  end if;

  if exists (select 1 from public.appointments where barber_id = p_barber) then
    update public.barbers set active = false where id = p_barber;
    return 'desativado';
  end if;

  delete from public.barbers where id = p_barber;
  if v_staff is not null then
    delete from public.business_staff where id = v_staff and role <> 'owner'
      and not exists (select 1 from public.barbers where staff_id = v_staff);
  end if;
  return 'excluido';
end;
$$;
revoke all on function public.remove_professional(uuid) from public, anon;
grant execute on function public.remove_professional(uuid) to authenticated;
