-- Histórico das alterações de configuração (painel → Gerencial → Histórico).
--
-- Registro feito no banco, por trigger, para nenhum caminho escapar: tela, assistente da ajuda ou outra função.
-- Fica de fora (decisão do dono, 17/12/2026):
--   - o administrador da plataforma (suporte) e as rotinas sem login: só ele mexe na plataforma;
--   - os campos da plataforma (status, prazo da demo, limite, domínio, slug) e os técnicos (opções de logo/ícone etc.);
--   - agendamentos (operação, não configuração) e observações de clientes (dado pessoal).
-- Só os campos que mudaram são guardados (antes/depois). Mudanças feitas por outro trigger (cascata do catálogo
-- para os serviços, horários padrão de profissional novo, exclusões em cascata) não entram: a ação que as causou já entrou.
-- Quem vê: o dono tudo; o profissional só o que diz respeito a ele (barber_id); a recepção nada.

create table private.historico_config (
  id bigint generated always as identity primary key,
  business_id uuid not null references public.businesses(id) on delete cascade,
  quando timestamptz not null default now(),
  grupo bigint not null default txid_current(),   -- mesma transação = mesma ação na tela
  area text not null check (area in ('site', 'regras', 'servicos', 'equipe', 'horarios', 'comissao', 'ausencias')),
  tabela text not null,
  registro_id text not null,
  acao text not null check (acao in ('criou', 'alterou', 'removeu')),
  barber_id uuid,       -- profissional a quem a mudança diz respeito (sem FK: continua depois que ele sai)
  alvo text,            -- nome do item na hora da mudança (serviço, profissional, dia)
  antes jsonb,
  depois jsonb,
  quem uuid not null,
  quem_nome text not null,
  origem text not null default 'painel' check (origem in ('painel', 'assistente'))
);
create index historico_config_negocio on private.historico_config (business_id, quando desc);
create index historico_config_profissional on private.historico_config (barber_id, quando desc) where barber_id is not null;
alter table private.historico_config enable row level security;  -- sem políticas: leitura só por historico_config()

comment on table private.historico_config is
  'Histórico das alterações de configuração do painel (trigger private.registrar_historico; leitura por public.historico_config).';

-- Campos acompanhados por tabela (lista fechada: coluna nova não entra sem decidir)
create or replace function private.historico_campos(p_tabela text)
returns text[]
language sql
immutable
set search_path to ''
as $$
  select case p_tabela
    when 'businesses' then array['name', 'tagline', 'description', 'logo_url', 'logo_variant', 'icone_url', 'background_url',
      'theme', 'primary_color', 'accent_color', 'staff_label', 'staff_label_plural', 'address', 'neighborhood', 'city',
      'phone', 'whatsapp', 'instagram', 'maps_url',
      'antecedencia_minutos', 'janela_dias', 'cancelar_ate_horas', 'booking_guest', 'booking_account']
    when 'catalogo_servicos' then array['name', 'description', 'price', 'duration_minutes', 'intervalo_minutos', 'active']
    when 'services' then array['oferece', 'preco_proprio', 'price', 'duracao_propria', 'duration_minutes']
    when 'barber_schedules' then array['active', 'morning_active', 'morning_start', 'morning_end',
      'afternoon_active', 'afternoon_start', 'afternoon_end', 'slot_duration_minutes']
    when 'barbers' then array['name', 'avatar_url', 'active']
    when 'business_staff' then array['nome', 'email', 'role', 'agenda_access']
    when 'comissoes' then array['percentual']
    when 'blocked_slots' then array['date', 'all_day', 'start_time', 'end_time', 'reason']
  end
$$;

create or replace function private.registrar_historico()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_uid uuid := auth.uid();
  v_old jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  v_new jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  v_reg jsonb := coalesce(v_new, v_old);
  v_acao text := case tg_op when 'INSERT' then 'criou' when 'UPDATE' then 'alterou' else 'removeu' end;
  v_biz uuid;
  v_barber uuid;
  v_alvo text;
  v_quem text;
  v_origem text := case when current_setting('app.origem', true) = 'assistente' then 'assistente' else 'painel' end;
  v_antes jsonb := '{}';
  v_depois jsonb := '{}';
  v_regras text[] := array['antecedencia_minutos', 'janela_dias', 'cancelar_ate_horas', 'booking_guest', 'booking_account'];
  c text;
  a jsonb;
  d jsonb;
begin
  -- Sem login (rotinas), suporte da plataforma e mudanças feitas por outro trigger: não registra
  if v_uid is null or pg_trigger_depth() > 1 or private.is_platform_admin() then
    return null;
  end if;

  foreach c in array private.historico_campos(tg_table_name) loop
    if tg_op = 'UPDATE' then
      if v_old -> c is distinct from v_new -> c then
        v_antes := v_antes || jsonb_build_object(c, v_old -> c);
        v_depois := v_depois || jsonb_build_object(c, v_new -> c);
      end if;
    elsif tg_op = 'INSERT' then
      if jsonb_typeof(v_new -> c) <> 'null' then v_depois := v_depois || jsonb_build_object(c, v_new -> c); end if;
    else
      if jsonb_typeof(v_old -> c) <> 'null' then v_antes := v_antes || jsonb_build_object(c, v_old -> c); end if;
    end if;
  end loop;
  if tg_op = 'UPDATE' and v_antes = '{}'::jsonb then
    return null;  -- salvou sem mudar nada que interessa
  end if;

  -- Negócio, profissional e nome do item
  case tg_table_name
    when 'businesses' then v_biz := (v_reg ->> 'id')::uuid;
    when 'catalogo_servicos' then v_biz := (v_reg ->> 'business_id')::uuid; v_alvo := v_reg ->> 'name';
    when 'barbers' then v_biz := (v_reg ->> 'business_id')::uuid; v_barber := (v_reg ->> 'id')::uuid; v_alvo := v_reg ->> 'name';
    when 'business_staff' then
      v_biz := (v_reg ->> 'business_id')::uuid;
      select b.id, b.name into v_barber, v_alvo from public.barbers b where b.staff_id = (v_reg ->> 'id')::uuid limit 1;
      v_alvo := coalesce(v_alvo, v_reg ->> 'nome', v_reg ->> 'email');
    else
      v_barber := (v_reg ->> 'barber_id')::uuid;
      select b.business_id, b.name into v_biz, v_alvo from public.barbers b where b.id = v_barber;
      if tg_table_name = 'barber_schedules' then
        v_alvo := v_alvo || ' · ' || (array['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'])[(v_reg ->> 'day_of_week')::int + 1];
      elsif tg_table_name = 'services' then
        v_alvo := coalesce((select cs.name from public.catalogo_servicos cs where cs.id = (v_reg ->> 'catalogo_id')::uuid), v_reg ->> 'name')
          || ' · ' || v_alvo;
      end if;
  end case;
  if v_biz is null then
    return null;
  end if;

  select coalesce(b.name, s.nome, split_part(s.email, '@', 1)) into v_quem
  from public.business_staff s left join public.barbers b on b.staff_id = s.id
  where s.business_id = v_biz and s.email = lower((select auth.jwt()) ->> 'email')
  limit 1;
  v_quem := coalesce(v_quem, split_part((select auth.jwt()) ->> 'email', '@', 1), 'Equipe');

  -- Meu site e Regras ficam em entradas separadas (filtros diferentes)
  if tg_table_name = 'businesses' then
    for a, d, c in
      select jsonb_object_agg(k, v_antes -> k), jsonb_object_agg(k, v_depois -> k), area
      from (select k, case when k = any (v_regras) then 'regras' else 'site' end as area from jsonb_object_keys(v_antes) k) x
      group by area
    loop
      insert into private.historico_config (business_id, area, tabela, registro_id, acao, alvo, antes, depois, quem, quem_nome, origem)
      values (v_biz, c, tg_table_name, v_reg ->> 'id', v_acao, null, a, d, v_uid, v_quem, v_origem);
    end loop;
    return null;
  end if;

  insert into private.historico_config (business_id, area, tabela, registro_id, acao, barber_id, alvo, antes, depois, quem, quem_nome, origem)
  values (
    v_biz,
    case tg_table_name
      when 'catalogo_servicos' then 'servicos' when 'services' then 'servicos'
      when 'barbers' then 'equipe' when 'business_staff' then 'equipe'
      when 'barber_schedules' then 'horarios' when 'comissoes' then 'comissao'
      when 'blocked_slots' then 'ausencias' end,
    tg_table_name,
    coalesce(v_reg ->> 'id', v_reg ->> 'barber_id'),
    v_acao, v_barber, v_alvo,
    nullif(v_antes, '{}'::jsonb), nullif(v_depois, '{}'::jsonb),
    v_uid, v_quem, v_origem);
  return null;
end;
$$;
revoke all on function private.registrar_historico() from public, anon, authenticated;

create trigger historico after update on public.businesses
  for each row execute function private.registrar_historico();
create trigger historico after insert or update or delete on public.catalogo_servicos
  for each row execute function private.registrar_historico();
create trigger historico after insert or update or delete on public.services
  for each row execute function private.registrar_historico();
create trigger historico after insert or update or delete on public.barber_schedules
  for each row execute function private.registrar_historico();
create trigger historico after insert or update or delete on public.barbers
  for each row execute function private.registrar_historico();
create trigger historico after insert or update or delete on public.business_staff
  for each row execute function private.registrar_historico();
create trigger historico after insert or update or delete on public.comissoes
  for each row execute function private.registrar_historico();
create trigger historico after insert or update or delete on public.blocked_slots
  for each row execute function private.registrar_historico();

-- Assistente da ajuda: marca a transação para o histórico mostrar "pelo assistente"
create or replace function private.ajuda_ia_tomar_proposta(p_id uuid)
returns table (business_id uuid, acao jsonb)
language plpgsql
security definer
set search_path to ''
as $$
begin
  perform set_config('app.origem', 'assistente', true);
  return query
  update private.ajuda_ia_perguntas q set acao_confirmada_em = now()
  where q.id = p_id and q.user_id = auth.uid() and q.acao is not null and q.acao_confirmada_em is null
  returning q.business_id, q.acao;
  if not found then
    raise exception 'sem_acao';
  end if;
end;
$$;

-- Leitura: período de até 366 dias (datas no horário de Brasília), mais recentes primeiro, no máximo 3000
create or replace function public.historico_config(p_business uuid, p_de date, p_ate date)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v_dono boolean := private.is_owner_of(p_business) or private.visitante_da_demo(p_business);
  v_meus uuid[];
begin
  if p_de is null or p_ate is null or p_ate < p_de or p_ate - p_de > 366 then
    raise exception 'periodo_invalido' using errcode = '22023';
  end if;
  select coalesce(array_agg(b.id), '{}') into v_meus
  from public.barbers b join public.business_staff s on s.id = b.staff_id
  where b.business_id = p_business and s.email = lower((select auth.jwt()) ->> 'email');
  if not v_dono and cardinality(v_meus) = 0 then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(to_jsonb(h) - 'business_id' - 'quem' order by h.quando desc, h.id desc)
    from (
      select * from private.historico_config h
      where h.business_id = p_business
        and h.quando >= (p_de::timestamp at time zone 'America/Sao_Paulo')
        and h.quando < ((p_ate + 1)::timestamp at time zone 'America/Sao_Paulo')
        and (v_dono or h.barber_id = any (v_meus))
      order by h.quando desc, h.id desc
      limit 3000
    ) h
  ), '[]'::jsonb);
end;
$$;
revoke all on function public.historico_config(uuid, date, date) from public;
grant execute on function public.historico_config(uuid, date, date) to authenticated, anon;

-- Guarda 24 meses (todo dia 1º, 03:40 em Brasília)
select cron.schedule('limpar-historico-config', '40 6 1 * *',
  $c$delete from private.historico_config where quando < now() - interval '24 months'$c$);
