-- Prospecção: botão "Gerar demo" e "Refazer logo" (só o administrador da plataforma).
-- A ficha (prospects.demo_ficha) é montada numa sessão com o Claude: Google + leitura do Instagram.
-- Ela fica pronta quando ganha a data "conferida_em" (Instagram conferido, ou procurado e não achado).
-- admin_criar_demo cria o negócio a partir da ficha e deixa o prospect em "Demo criada" com o robô pausado
-- (aguardando revisão); as logos e o ícone são gerados em seguida pela página (Edge Functions gerar-logo e gerar-icone).

comment on column public.prospects.demo_ficha is
  'Ficha para gerar a demonstração (marca, frase, profissionais, serviços, horários, cores, capa, WhatsApp, logo e fontes). '
  'Pronta quando tem "conferida_em" (Instagram conferido). Nula = sem ficha.';

-- Turnos do dia a partir dos intervalos da ficha ([["09:00","12:00"],["13:30","20:00"]]): o primeiro é a manhã e o
-- último a tarde; um intervalo só vira manhã e/ou tarde conforme passa do meio-dia.
create or replace function private.turnos_da_ficha(p_intervalos jsonb)
returns table (ativo boolean, inicio time, fim time, manha boolean, manha_ini time, manha_fim time,
               tarde boolean, tarde_ini time, tarde_fim time)
language plpgsql immutable set search_path = '' as $$
declare
  n int := coalesce(jsonb_array_length(p_intervalos), 0);
  i1 time; f1 time; i2 time; f2 time;
begin
  if n = 0 then
    return query select false, '09:00'::time, '18:00'::time, false, '09:00'::time, '12:00'::time, false, '13:00'::time, '18:00'::time;
    return;
  end if;
  i1 := (p_intervalos->0->>0)::time;  f1 := (p_intervalos->0->>1)::time;
  i2 := (p_intervalos->(n-1)->>0)::time;  f2 := (p_intervalos->(n-1)->>1)::time;
  if n > 1 then
    return query select true, i1, f2, true, i1, f1, true, i2, f2;
  elsif f1 <= '12:00' then
    return query select true, i1, f1, true, i1, f1, false, '13:00'::time, '18:00'::time;
  elsif i1 >= '12:00' then
    return query select true, i1, f1, false, '09:00'::time, '12:00'::time, true, i1, f1;
  else
    return query select true, i1, f1, true, i1, '12:00'::time, true, '12:00'::time, f1;
  end if;
end;
$$;

create or replace function public.admin_criar_demo(p_prospect uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  pr public.prospects%rowtype;
  f jsonb;
  v_slug text;
  v_fone text;
  v_biz uuid;
  v_pros jsonb;
  v_servicos jsonb;
  br record;
  d int;
  t record;
begin
  if not private.is_platform_admin() then
    raise exception 'acesso_negado' using errcode = '42501';
  end if;

  select * into pr from public.prospects where id = p_prospect for update;
  if not found then raise exception 'prospect_inexistente'; end if;
  f := pr.demo_ficha;
  if f is null or not (f ? 'conferida_em') then raise exception 'ficha_incompleta'; end if;
  if pr.demo_slug is not null or pr.status <> 'novo' or pr.excluido_em is not null then
    raise exception 'demo_ja_criada';
  end if;

  v_slug := f->>'slug';
  if v_slug is null or exists (select 1 from public.businesses where slug = v_slug) then
    raise exception 'endereco_em_uso';
  end if;

  v_fone := regexp_replace(coalesce(f->>'whatsapp', pr.phone, ''), '\D', '', 'g');
  v_fone := regexp_replace(v_fone, '^55(?=\d{10,11}$)', '');

  -- Sem nome de profissional nas fontes: um profissional com o nome do negócio
  v_pros := coalesce(nullif(f->'profissionais', '[]'::jsonb), jsonb_build_array(jsonb_build_object('nome', f->>'brand_core')));
  select coalesce(jsonb_agg(jsonb_build_object('name', s->>'nome', 'price', s->'preco', 'duration', s->'duracao')), '[]'::jsonb)
    into v_servicos from jsonb_array_elements(coalesce(f->'servicos', '[]'::jsonb)) s;

  perform set_config('app.sem_aviso', 'on', true);

  v_biz := private.create_business(jsonb_build_object(
    'slug', v_slug,
    'name', f->>'nome',
    'category', f->>'categoria',
    'tagline', f->>'tagline',
    'background_url', f->>'capa',
    'theme', f->>'tema',
    'primary_color', f->>'cor_primaria',
    'accent_color', f->>'cor_destaque',
    'staff_label', f->>'staff_label',
    'staff_label_plural', f->>'staff_label_plural',
    'address', split_part(f->>'endereco', ' - ', 1),
    'neighborhood', f->>'bairro',
    'city', coalesce(f->>'cidade', 'Brusque'),
    'phone', case when length(v_fone) >= 10
                  then '(' || left(v_fone, 2) || ') ' || substr(v_fone, 3, length(v_fone) - 6) || '-' || right(v_fone, 4) end,
    'whatsapp', case when length(v_fone) >= 10 then '55' || v_fone end,
    'instagram', f->>'instagram',
    'maps_url', coalesce(f->>'maps_url', pr.maps_url),
    'google_place_id', pr.google_place_id,
    'status', 'demo',
    'services', v_servicos,
    'professionals', (select jsonb_agg(jsonb_build_object(
        'name', p->>'nome',
        'slug', trim(both '-' from regexp_replace(
          translate(lower(p->>'nome'), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]+', '-', 'g'))))
      from jsonb_array_elements(v_pros) p)
  ));

  update public.businesses
     set brand_core = f->>'brand_core', brand_descriptor = f->>'brand_descriptor'
   where id = v_biz;

  -- Horário de atendimento de cada profissional (0 = domingo), no lugar do horário padrão criado com ele
  for br in select id from public.barbers where business_id = v_biz loop
    delete from public.barber_schedules where barber_id = br.id;
    for d in 0..6 loop
      select * into t from private.turnos_da_ficha(f->'horarios'->(d::text));
      insert into public.barber_schedules (barber_id, day_of_week, start_time, end_time, slot_duration_minutes, active,
        morning_active, morning_start, morning_end, afternoon_active, afternoon_start, afternoon_end)
      values (br.id, d, t.inicio, t.fim, 30, t.ativo, t.manha, t.manha_ini, t.manha_fim, t.tarde, t.tarde_ini, t.tarde_fim);
    end loop;
  end loop;

  update public.prospects
     set demo_slug = v_slug, status = 'demo_criada', robo_pausado = true,
         demo_ficha = f || jsonb_build_object('demo_criada_em', now())
   where id = p_prospect;

  return jsonb_build_object('business_id', v_biz, 'slug', v_slug);
end;
$$;

-- Logos geradas para a demo: guarda as opções e já usa a primeira (troca em Meu site → Logo, como suporte).
create or replace function public.admin_salvar_logos(p_business uuid, p_opcoes text[])
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_platform_admin() then
    raise exception 'acesso_negado' using errcode = '42501';
  end if;
  if coalesce(array_length(p_opcoes, 1), 0) = 0 then
    raise exception 'opcoes_invalidas';
  end if;
  update public.businesses set logo_options = p_opcoes, logo_url = p_opcoes[1] where id = p_business;
  if not found then
    raise exception 'negocio_inexistente';
  end if;
end;
$$;

revoke execute on function public.admin_criar_demo(uuid) from public, anon;
revoke execute on function public.admin_salvar_logos(uuid, text[]) from public, anon;
grant execute on function public.admin_criar_demo(uuid) to authenticated;
grant execute on function public.admin_salvar_logos(uuid, text[]) to authenticated;
