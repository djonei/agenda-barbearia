-- WhatsApp conferido: o robô pergunta ao próprio WhatsApp se o número tem conta (fixo também pode ter),
-- tentando primeiro o WhatsApp da ficha (Instagram) e depois o telefone do Google.
-- tem = whatsapp_numero tem conta; nao_tem = nenhum dos números tem; sem_numero = negócio sem telefone; nulo = falta conferir.
alter table public.prospects
  add column if not exists whatsapp_conferido text check (whatsapp_conferido in ('tem', 'nao_tem', 'sem_numero')),
  add column if not exists whatsapp_numero text,
  add column if not exists whatsapp_conferido_em timestamptz;

comment on column public.prospects.whatsapp_conferido is
  'Resultado da conferência do robô (tem / nao_tem / sem_numero); nulo = falta conferir. Volta a nulo quando o telefone ou o WhatsApp da ficha mudam.';
comment on column public.prospects.whatsapp_numero is
  'Número (só dígitos, sem 55) que tem WhatsApp: o da ficha ou o do Google. O robô escreve para ele.';

-- Telefone ou WhatsApp da ficha mudou: confere de novo
create or replace function private.reconferir_whatsapp() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.phone is distinct from old.phone or (new.demo_ficha->>'whatsapp') is distinct from (old.demo_ficha->>'whatsapp') then
    new.whatsapp_conferido := null;
    new.whatsapp_numero := null;
    new.whatsapp_conferido_em := null;
  end if;
  return new;
end $$;

drop trigger if exists reconferir_whatsapp on public.prospects;
create trigger reconferir_whatsapp before update of phone, demo_ficha on public.prospects
  for each row execute function private.reconferir_whatsapp();

-- Sem nenhum número: não precisa do robô
update public.prospects set whatsapp_conferido = 'sem_numero', whatsapp_conferido_em = now()
where whatsapp_conferido is null
  and coalesce(regexp_replace(phone, '\D', '', 'g'), '') = ''
  and coalesce(regexp_replace(demo_ficha->>'whatsapp', '\D', '', 'g'), '') = '';

-- Gerar demo recusa quem não tem WhatsApp
CREATE OR REPLACE FUNCTION public.admin_criar_demo(p_prospect uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  perform set_config('app.origem', 'plataforma', true);  -- histórico ignora (página da plataforma)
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
  -- O robô conferiu e não há WhatsApp: não gasta imagens numa demo que ninguém vai receber
  if pr.whatsapp_conferido in ('nao_tem', 'sem_numero') then
    raise exception 'sem_whatsapp';
  end if;

  v_slug := f->>'slug';
  if v_slug is null or exists (select 1 from public.businesses where slug = v_slug) then
    raise exception 'endereco_em_uso';
  end if;

  v_fone := regexp_replace(coalesce(f->>'whatsapp', pr.phone, ''), '\D', '', 'g');
  v_fone := regexp_replace(v_fone, '^55(?=\d{10,11}$)', '');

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
$function$;
