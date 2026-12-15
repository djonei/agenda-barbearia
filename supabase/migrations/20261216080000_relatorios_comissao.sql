-- Relatórios e comissão.
--
-- Faturamento = soma de appointments.preco dos atendimentos do período (passado, ativo, sem falta).
-- O dono vê o negócio todo; os demais veem só os próprios números (recepção sem profissional não vê nada).
-- Comissão: percentual por profissional, definido pelo dono, aplicado sobre o faturamento do período.

-- ---------- Percentual de comissão por profissional ----------
-- Fora de public.barbers porque aquela tabela é lida pelo site público.
create table if not exists public.comissoes (
  barber_id     uuid primary key references public.barbers(id) on delete cascade,
  percentual    numeric(5,2) not null check (percentual between 0 and 100),
  atualizado_em timestamptz not null default now()
);
alter table public.comissoes enable row level security;

drop policy if exists comissoes_ler on public.comissoes;
create policy comissoes_ler on public.comissoes for select to authenticated
  using (
    (select private.is_my_barber(barber_id))
    or exists (select 1 from public.barbers b where b.id = barber_id and (select private.is_owner_of(b.business_id)))
  );

drop policy if exists comissoes_dono on public.comissoes;
create policy comissoes_dono on public.comissoes for all to authenticated
  using (exists (select 1 from public.barbers b where b.id = barber_id and (select private.is_owner_of(b.business_id))))
  with check (exists (select 1 from public.barbers b where b.id = barber_id and (select private.is_owner_of(b.business_id))));

revoke all on public.comissoes from anon, authenticated;
grant select, insert, update, delete on public.comissoes to authenticated;

-- ---------- Relatório do período ----------
create or replace function public.relatorio_negocio(p_business uuid, p_de date, p_ate date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_dono   boolean := private.is_owner_of(p_business);
  v_agora  timestamp := now() at time zone 'America/Sao_Paulo';
  v_dias   int := p_ate - p_de + 1;
  v_ant_de date := p_de - (p_ate - p_de + 1);
  v_ant_ate date := p_de - 1;
  r jsonb;
begin
  if p_de is null or p_ate is null or p_ate < p_de or v_dias > 366 then
    raise exception 'periodo_invalido' using errcode = '22023';
  end if;
  -- Mês fechado compara com o mês anterior inteiro; outros períodos, com os mesmos dias imediatamente antes
  if extract(day from p_de) = 1 and p_ate = (date_trunc('month', p_de) + interval '1 month - 1 day')::date then
    v_ant_de := (p_de - interval '1 month')::date;
  end if;

  with vis as (
    select b.id, b.name, coalesce(c.percentual, 0) as pct
    from public.barbers b
    left join public.comissoes c on c.barber_id = b.id
    where b.business_id = p_business and (v_dono or private.is_my_barber(b.id))
  ),
  ag as (
    select a.*, v.name as profissional, v.pct, sv.name as servico, private.fone_cliente(a.client_phone) as fone,
           (a.date + a.start_time) <= v_agora as passado,
           (a.date + a.start_time) <= v_agora and a.status = 'active' and a.presenca is null as atendido
    from public.appointments a
    join vis v on v.id = a.barber_id
    left join public.services sv on sv.id = a.service_id
    where a.date between v_ant_de and p_ate
  ),
  per as (select * from ag where date between p_de and p_ate),
  ant as (select * from ag where date between v_ant_de and v_ant_ate),
  -- Primeira visita de cada cliente (todo o histórico visível), para contar os novos do período
  primeira as (
    select private.fone_cliente(a.client_phone) as fone, min(a.date) as dia
    from public.appointments a join vis v on v.id = a.barber_id
    where a.status = 'active' and a.presenca is null and (a.date + a.start_time) <= v_agora
      and private.fone_cliente(a.client_phone) is not null
    group by 1
  )
  select jsonb_build_object(
    'de', p_de, 'ate', p_ate, 'dono', v_dono,
    'profissionais_visiveis', (select count(*) from vis),
    'total', (
      select jsonb_build_object(
        'faturamento', coalesce(sum(preco) filter (where atendido), 0),
        'atendimentos', count(*) filter (where atendido),
        'faltas', count(*) filter (where presenca = 'faltou'),
        'cancelamentos', count(*) filter (where status = 'cancelled'),
        'comissao', coalesce(round(sum(preco * pct / 100) filter (where atendido), 2), 0),
        'clientes', count(distinct fone) filter (where atendido),
        'clientes_novos', (select count(*) from primeira p where p.dia between p_de and p_ate),
        'marcado_a_receber', coalesce(sum(preco) filter (where not passado and status = 'active'), 0),
        'marcados', count(*) filter (where not passado and status = 'active')
      ) from per
    ),
    'anterior', (
      select jsonb_build_object(
        'de', v_ant_de, 'ate', v_ant_ate,
        'faturamento', coalesce(sum(preco) filter (where atendido), 0),
        'atendimentos', count(*) filter (where atendido)
      ) from ant
    ),
    'por_profissional', coalesce((
      select jsonb_agg(x order by (x->>'faturamento')::numeric desc, x->>'nome') from (
        select jsonb_build_object(
          'barber_id', v.id, 'nome', v.name, 'percentual', v.pct,
          'atendimentos', count(p.id) filter (where p.atendido),
          'faturamento', coalesce(sum(p.preco) filter (where p.atendido), 0),
          'faltas', count(p.id) filter (where p.presenca = 'faltou'),
          'comissao', coalesce(round(sum(p.preco * v.pct / 100) filter (where p.atendido), 2), 0)
        ) as x
        from vis v left join per p on p.barber_id = v.id
        group by v.id, v.name, v.pct
      ) y
    ), '[]'::jsonb),
    'por_servico', coalesce((
      select jsonb_agg(jsonb_build_object('nome', servico, 'atendimentos', n, 'faturamento', f) order by f desc, n desc)
      from (
        select coalesce(servico, 'Sem serviço') as servico, count(*) as n, coalesce(sum(preco), 0) as f
        from per where atendido group by 1
      ) s
    ), '[]'::jsonb),
    'por_dia', coalesce((
      select jsonb_agg(jsonb_build_object('dia', d::date,
               'faturamento', coalesce((select sum(preco) from per where per.date = d::date and atendido), 0),
               'atendimentos', (select count(*) from per where per.date = d::date and atendido))
             order by d)
      from generate_series(p_de, p_ate, interval '1 day') d
    ), '[]'::jsonb)
  ) into r;

  return r;
end;
$$;

revoke all on function public.relatorio_negocio(uuid, date, date) from public, anon;
grant execute on function public.relatorio_negocio(uuid, date, date) to authenticated;
