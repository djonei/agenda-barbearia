-- Lista de clientes (CRM) do painel.
--
-- Não há cadastro de cliente: o cliente é o telefone (só os dígitos) dentro do negócio, e tudo
-- é calculado a partir dos agendamentos. Cada pessoa da equipe vê só os agendamentos que já pode
-- gerenciar na agenda (private.pode_gerenciar_agenda): o dono e quem gerencia a equipe veem todos
-- os clientes; os demais, só os que atenderam, e só o histórico com eles.
--
-- Também passa a guardar o preço no agendamento, na hora em que é feito, para o histórico e os
-- relatórios não mudarem quando o preço do serviço for reajustado.

-- ---------- Preço guardado no agendamento ----------
alter table public.appointments
  add column if not exists preco numeric(10,2) check (preco >= 0);

-- Agendamentos que já existem: o preço atual do serviço (é o melhor que se tem)
update public.appointments a
set preco = s.price
from public.services s
where s.id = a.service_id and a.preco is null;

-- Pelo app o preço sempre vem do serviço e não pode ser mudado à mão; se o serviço mudar
-- (remarcar com outro profissional), vale o preço do novo serviço.
create or replace function private.appointments_preco()
returns trigger language plpgsql set search_path = '' as $$
declare
  v_app boolean := current_user in ('authenticated', 'anon');
begin
  if tg_op = 'INSERT' then
    if v_app or new.preco is null then
      new.preco := (select s.price from public.services s where s.id = new.service_id);
    end if;
  elsif new.service_id is distinct from old.service_id then
    new.preco := (select s.price from public.services s where s.id = new.service_id);
  elsif v_app then
    new.preco := old.preco;
  end if;
  return new;
end;
$$;

drop trigger if exists appointments_preco on public.appointments;
create trigger appointments_preco before insert or update on public.appointments
  for each row execute function private.appointments_preco();

-- ---------- Telefone como identidade do cliente ----------
-- Só os dígitos, sem zeros à esquerda e sem o 55 do Brasil. Menos de 8 dígitos não identifica ninguém.
create or replace function private.fone_cliente(p text)
returns text language sql immutable set search_path = '' as $$
  select case
           when length(d) in (12, 13) and d like '55%' then substr(d, 3)
           when length(d) >= 8 then d
         end
  from (select ltrim(regexp_replace(coalesce(p, ''), '\D', '', 'g'), '0') as d) x;
$$;

-- ---------- Observação do cliente (o que não dá para calcular) ----------
create table if not exists public.clientes_observacoes (
  business_id    uuid not null references public.businesses(id) on delete cascade,
  fone           text not null,
  observacao     text not null check (char_length(observacao) <= 2000),
  atualizado_em  timestamptz not null default now(),
  atualizado_por text,
  primary key (business_id, fone)
);
alter table public.clientes_observacoes enable row level security;
-- Sem políticas: só se lê e grava pelas funções abaixo, que conferem quem vê o cliente.
revoke all on public.clientes_observacoes from anon, authenticated;

-- ---------- Agendamentos que quem chama pode ver, com o telefone normalizado ----------
create or replace function private.agendamentos_clientes(p_business uuid)
returns table(
  id uuid, barber_id uuid, client_name text, client_phone text, fone text, date date,
  start_time time, end_time time, status text, presenca text, cancelled_by text, created_by text,
  preco numeric, profissional text, servico text, passado boolean, atendido boolean
)
language sql stable security definer set search_path = '' as $$
  with agora as (select (now() at time zone 'America/Sao_Paulo') as t),
  vis as (
    select b.id, b.name from public.barbers b
    where b.business_id = p_business and private.pode_gerenciar_agenda(b.id)
  )
  select a.id, a.barber_id, a.client_name, a.client_phone, private.fone_cliente(a.client_phone),
         a.date, a.start_time, a.end_time, a.status, a.presenca, a.cancelled_by, a.created_by,
         a.preco, v.name, sv.name,
         (a.date + a.start_time) <= (select t from agora),
         (a.date + a.start_time) <= (select t from agora) and a.status = 'active' and a.presenca is null
  from public.appointments a
  join vis v on v.id = a.barber_id
  left join public.services sv on sv.id = a.service_id
  where private.fone_cliente(a.client_phone) is not null;
$$;

revoke all on function private.agendamentos_clientes(uuid) from public, anon, authenticated;

-- ---------- Lista de clientes ----------
-- situacao:
--   novo       ainda não veio, ou veio uma vez
--   frequente  dentro do ritmo dele
--   atrasado   passou de 1,5x o intervalo médio (mínimo 14 dias) e não tem horário marcado
--   sumiu      passou de 2x o intervalo médio (mínimo 30 dias; 60 se só veio uma vez) e não tem horário marcado
create or replace function public.clientes_do_negocio(p_business uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  with ag as (select * from private.agendamentos_clientes(p_business)),
  por as (
    select fone,
           (array_agg(client_name order by date desc, start_time desc))[1] as nome,
           (array_agg(client_phone order by date desc, start_time desc))[1] as telefone,
           count(*) filter (where atendido) as atendimentos,
           count(distinct date) filter (where atendido) as dias_atendidos,
           count(*) filter (where presenca = 'faltou') as faltas,
           count(*) filter (where status = 'cancelled') as cancelamentos,
           min(date) filter (where atendido) as primeira_visita,
           max(date) filter (where atendido) as ultima_visita,
           min(date + start_time) filter (where not passado and status = 'active') as proximo,
           coalesce(sum(preco) filter (where atendido), 0) as gasto,
           mode() within group (order by profissional) filter (where atendido) as profissional,
           mode() within group (order by servico) filter (where atendido) as servico
    from ag
    group by fone
  ),
  calc as (
    select p.*,
           case when dias_atendidos >= 2
                then round((ultima_visita - primeira_visita)::numeric / (dias_atendidos - 1)) end as intervalo,
           (now() at time zone 'America/Sao_Paulo')::date - ultima_visita as dias_sem_vir
    from por p
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'fone', fone, 'nome', nome, 'telefone', telefone,
           'atendimentos', atendimentos, 'faltas', faltas, 'cancelamentos', cancelamentos,
           'primeira_visita', primeira_visita, 'ultima_visita', ultima_visita, 'proximo', proximo,
           'gasto', gasto, 'profissional', profissional, 'servico', servico,
           'intervalo', intervalo, 'dias_sem_vir', dias_sem_vir,
           'situacao', case
             when atendimentos = 0 then 'novo'
             when proximo is null
                  and dias_sem_vir > case when intervalo is null then 60
                                          else greatest(2 * intervalo, 30) end then 'sumiu'
             when proximo is null and intervalo is not null
                  and dias_sem_vir > greatest(1.5 * intervalo, 14) then 'atrasado'
             when atendimentos = 1 then 'novo'
             else 'frequente'
           end
         ) order by ultima_visita desc nulls first, nome), '[]'::jsonb)
  from calc;
$$;

revoke all on function public.clientes_do_negocio(uuid) from public, anon;
grant execute on function public.clientes_do_negocio(uuid) to authenticated;

-- ---------- Histórico e observação de um cliente ----------
create or replace function public.historico_cliente(p_business uuid, p_fone text)
returns jsonb language sql stable security definer set search_path = '' as $$
  with ag as (
    select * from private.agendamentos_clientes(p_business)
    where fone = private.fone_cliente(p_fone)
  )
  select jsonb_build_object(
    'observacao', (
      select o.observacao from public.clientes_observacoes o
      where o.business_id = p_business and o.fone = private.fone_cliente(p_fone)
        and exists (select 1 from ag)
    ),
    'agendamentos', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', id, 'barber_id', barber_id, 'client_name', client_name, 'date', date,
               'start_time', start_time, 'end_time', end_time, 'status', status, 'presenca', presenca,
               'cancelled_by', cancelled_by, 'created_by', created_by, 'preco', preco,
               'profissional', profissional, 'servico', servico, 'passado', passado
             ) order by date desc, start_time desc)
      from ag
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.historico_cliente(uuid, text) from public, anon;
grant execute on function public.historico_cliente(uuid, text) to authenticated;

-- Grava (ou apaga, se vier vazia) a observação; só quem vê o cliente.
create or replace function public.salvar_observacao_cliente(p_business uuid, p_fone text, p_texto text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_fone  text := private.fone_cliente(p_fone);
  v_texto text := nullif(btrim(coalesce(p_texto, '')), '');
begin
  if v_fone is null
     or not exists (select 1 from private.agendamentos_clientes(p_business) a where a.fone = v_fone) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if v_texto is null then
    delete from public.clientes_observacoes where business_id = p_business and fone = v_fone;
  else
    insert into public.clientes_observacoes (business_id, fone, observacao, atualizado_em, atualizado_por)
    values (p_business, v_fone, left(v_texto, 2000), now(), lower((select auth.jwt()) ->> 'email'))
    on conflict (business_id, fone) do update
      set observacao = excluded.observacao, atualizado_em = excluded.atualizado_em,
          atualizado_por = excluded.atualizado_por;
  end if;
end;
$$;

revoke all on function public.salvar_observacao_cliente(uuid, text, text) from public, anon;
grant execute on function public.salvar_observacao_cliente(uuid, text, text) to authenticated;
