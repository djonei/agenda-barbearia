-- Domínio escolhido na hora de virar cliente: fica guardado até funcionar.
-- Só vira custom_domain (usado no QR, nos links e no roteamento) quando o apontamento for confirmado em Clientes → Verificar.
alter table public.businesses add column if not exists dominio_escolhido text;
comment on column public.businesses.dominio_escolhido is
  'Domínio que a dona escolheu e ainda não funciona (registro e apontamento em andamento). Nulo = nenhum pendente.';

-- Prospecção → Cliente (domínio vai para dominio_escolhido, não para custom_domain).
-- Dá o acesso de dona (profissional da demo, outra pessoa que atende ou só administra), grava plano, domínio
-- e responsável, tira o negócio da demonstração e fecha o cartão (status cliente, robô parado).
create or replace function public.admin_virar_cliente(
  p_prospect uuid,
  p_email text,
  p_dono uuid,            -- profissional da demo que é a dona (ou nulo)
  p_dono_nome text,       -- outra pessoa: nome
  p_dono_atende boolean,  -- outra pessoa: entra na equipe (aparece no site)
  p_limite int,           -- profissionais no plano
  p_dominio text          -- opcional
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  pr public.prospects%rowtype;
  b public.businesses%rowtype;
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_nome text := btrim(regexp_replace(coalesce(p_dono_nome, ''), '\s+', ' ', 'g'));
  v_dominio text := nullif(regexp_replace(regexp_replace(regexp_replace(lower(btrim(coalesce(p_dominio, ''))), '^https?://', ''), '/.*$', ''), '^www\.', ''), '');
  v_staff uuid;
  v_barber uuid;
  v_base text;
  v_slug text;
  v_n int := 1;
  v_ativos int;
  v_dono_nome text;
begin
  if not private.is_platform_admin() then
    raise exception 'acesso_negado' using errcode = '42501';
  end if;

  select * into pr from public.prospects where id = p_prospect for update;
  if not found then raise exception 'prospect_inexistente'; end if;
  select * into b from public.businesses where slug = pr.demo_slug for update;
  if not found then raise exception 'sem_demo'; end if;
  if b.status <> 'demo' then raise exception 'nao_e_demo'; end if;

  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'email_invalido'; end if;
  if v_dominio is not null and v_dominio !~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' then
    raise exception 'dominio_invalido';
  end if;
  if v_dominio is not null and exists (
    select 1 from public.businesses x
    where x.id <> b.id and (x.custom_domain in (v_dominio, 'www.' || v_dominio, regexp_replace(v_dominio, '^www\.', ''))
                            or x.dominio_escolhido = regexp_replace(v_dominio, '^www\.', ''))
  ) then
    raise exception 'dominio_em_uso';
  end if;

  perform set_config('app.sem_aviso', 'on', true);

  -- Quem é a dona
  if p_dono is not null then
    select br.id, br.name into v_barber, v_dono_nome from public.barbers br where br.id = p_dono and br.business_id = b.id;
    if v_barber is null then raise exception 'profissional_inexistente'; end if;
    insert into public.business_staff (business_id, email, role)
    values (b.id, v_email, 'owner')
    on conflict (business_id, email) do update set role = 'owner'
    returning id into v_staff;
    update public.barbers set staff_id = v_staff where id = v_barber;
  else
    if char_length(v_nome) < 2 then raise exception 'nome_invalido'; end if;
    v_dono_nome := v_nome;
    insert into public.business_staff (business_id, email, role, nome)
    values (b.id, v_email, 'owner', case when coalesce(p_dono_atende, false) then null else v_nome end)
    on conflict (business_id, email) do update set role = 'owner', nome = excluded.nome
    returning id into v_staff;

    if coalesce(p_dono_atende, false) then
      v_base := trim(both '-' from regexp_replace(translate(lower(v_nome), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]+', '-', 'g'));
      if v_base = '' then v_base := 'profissional'; end if;
      v_slug := v_base;
      while exists (select 1 from public.barbers where business_id = b.id and slug = v_slug) loop
        v_n := v_n + 1;
        v_slug := v_base || '-' || v_n;
      end loop;
      insert into public.barbers (business_id, name, slug, staff_id)
      values (b.id, v_nome, v_slug, v_staff)
      returning id into v_barber;
      -- Serviços do negócio e os mesmos horários do primeiro profissional (no lugar dos horários padrão do cadastro)
      insert into public.services (barber_id, catalogo_id)
      select v_barber, c.id from public.catalogo_servicos c where c.business_id = b.id and c.active
        and not exists (select 1 from public.services s where s.barber_id = v_barber and s.catalogo_id = c.id);
      delete from public.barber_schedules where barber_id = v_barber;
      insert into public.barber_schedules (barber_id, day_of_week, start_time, end_time, slot_duration_minutes, active,
        morning_active, morning_start, morning_end, afternoon_active, afternoon_start, afternoon_end)
      select v_barber, s.day_of_week, s.start_time, s.end_time, s.slot_duration_minutes, s.active,
        s.morning_active, s.morning_start, s.morning_end, s.afternoon_active, s.afternoon_start, s.afternoon_end
      from public.barber_schedules s
      where s.barber_id = (select br.id from public.barbers br where br.business_id = b.id and br.active and br.id <> v_barber
                           order by br.created_at limit 1);
    end if;
  end if;

  -- Plano: não pode ficar abaixo da equipe ativa
  select count(*) into v_ativos from public.barbers where business_id = b.id and active;
  if p_limite is null or p_limite < greatest(v_ativos, 1) or p_limite > 100 then
    raise exception 'limite_invalido';
  end if;

  update public.businesses set
    status = 'active',
    demo_expires_at = null,
    staff_limit = p_limite,
    dominio_escolhido = coalesce(v_dominio, dominio_escolhido)
  where id = b.id;

  insert into public.business_accounts (business_id, owner_name, owner_phone, updated_at)
  values (b.id, v_dono_nome, b.phone, now())
  on conflict (business_id) do update set owner_name = excluded.owner_name,
    owner_phone = coalesce(excluded.owner_phone, public.business_accounts.owner_phone), updated_at = now();

  update public.prospects set
    status = 'cliente', robo_pausado = true, next_action_at = null, lost_reason = null,
    plan_staff = case when p_limite <= 2 then 2 when p_limite <= 5 then 5 else 10 end
  where id = pr.id;

  return jsonb_build_object('slug', b.slug, 'business_id', b.id, 'whatsapp', b.whatsapp, 'dono', v_dono_nome);
end;
$$;
revoke all on function public.admin_virar_cliente(uuid, text, uuid, text, boolean, int, text) from public, anon;
grant execute on function public.admin_virar_cliente(uuid, text, uuid, text, boolean, int, text) to authenticated;
