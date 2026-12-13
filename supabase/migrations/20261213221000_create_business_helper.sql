-- Cria um negócio completo (profissionais, serviços, horários) a partir de um JSON.
-- Uso interno (só via SQL administrativo), fora da API pública.
create or replace function private.create_business(p jsonb)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_biz uuid;
  v_barber uuid;
  v_staff uuid;
  v_end time;
  pro jsonb;
  svc jsonb;
  d int;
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

    -- Segunda (1) a sábado (6); sábado encerra às 17h
    for d in 1..6 loop
      v_end := case when d = 6 then time '17:00' else time '19:00' end;
      insert into public.barber_schedules (barber_id, day_of_week, start_time, end_time, slot_duration_minutes,
        active, morning_active, morning_start, morning_end, afternoon_active, afternoon_start, afternoon_end)
      values (v_barber, d, time '09:00', v_end, coalesce((p->>'slot_minutes')::int, 30),
        true, true, time '09:00', time '12:00', true, time '13:30', v_end);
    end loop;
  end loop;

  return v_biz;
end;
$$;
revoke all on function private.create_business(jsonb) from public, anon, authenticated;
