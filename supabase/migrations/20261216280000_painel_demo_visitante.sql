-- Painel das demonstrações aberto para ver, sem login.
-- Quem não entrou na conta abre /<slug>/admin de um negócio em demonstração (dentro do prazo) e vê tudo como o dono.
-- Só leitura: nenhuma regra de gravação muda, e o app não envia gravações nesse modo.

-- Visitante sem login num negócio em demonstração ainda no prazo
create or replace function private.visitante_da_demo(p_business uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is null and exists (
    select 1 from public.businesses b
    where b.id = p_business and b.status = 'demo'
      and (b.demo_expires_at is null or b.demo_expires_at > now())
  );
$$;

create or replace function private.visitante_da_demo_profissional(p_barber uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.visitante_da_demo((select br.business_id from public.barbers br where br.id = p_barber));
$$;

-- O app pergunta se abre o painel em modo visitante
create or replace function public.painel_visitante(p_business uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.visitante_da_demo(p_business);
$$;
revoke all on function public.painel_visitante(uuid) from public;
grant execute on function public.painel_visitante(uuid) to anon, authenticated;

-- O link do cliente (token_cliente) dá poder de cancelar e remarcar: o visitante lê todas as colunas, menos essa.
revoke select on public.appointments from anon;
grant select (id, barber_id, service_id, client_id, client_name, client_phone, date, start_time, end_time, status,
              created_by, cancelled_by, created_at, extras, fim_ocupado, preco, presenca, presenca_em, servicos_descricao)
  on public.appointments to anon;

create policy appointments_demo_visitante on public.appointments
  for select to anon using (private.visitante_da_demo_profissional(barber_id));

create policy clients_demo_visitante on public.clients
  for select to anon using (exists (
    select 1 from public.appointments a
    where a.client_id = clients.id and private.visitante_da_demo_profissional(a.barber_id)
  ));

create policy blocked_demo_visitante on public.blocked_slots
  for select to anon using (private.visitante_da_demo_profissional(barber_id));

grant select on public.comissoes to anon;
create policy comissoes_demo_visitante on public.comissoes
  for select to anon using (private.visitante_da_demo_profissional(barber_id));

create policy services_demo_visitante on public.services
  for select to anon using (private.visitante_da_demo_profissional(barber_id));

create policy catalogo_demo_visitante on public.catalogo_servicos
  for select to anon using (private.visitante_da_demo(business_id));

-- Clientes e Relatórios: o visitante vê como o dono
create or replace function private.agendamentos_clientes(p_business uuid)
 returns table(id uuid, barber_id uuid, client_name text, client_phone text, fone text, date date, start_time time without time zone, end_time time without time zone, status text, presenca text, cancelled_by text, created_by text, preco numeric, profissional text, servico text, passado boolean, atendido boolean)
 language sql
 stable security definer
 set search_path to ''
as $function$
  with agora as (select (now() at time zone 'America/Sao_Paulo') as t),
  vis as (
    select b.id, b.name from public.barbers b
    where b.business_id = p_business
      and (private.pode_gerenciar_agenda(b.id) or private.visitante_da_demo(p_business))
  )
  select a.id, a.barber_id, a.client_name, a.client_phone, private.fone_cliente(a.client_phone),
         a.date, a.start_time, a.end_time, a.status, a.presenca, a.cancelled_by, a.created_by,
         a.preco, v.name, coalesce(a.servicos_descricao, sv.name),
         (a.date + a.start_time) <= (select t from agora),
         (a.date + a.start_time) <= (select t from agora) and a.status = 'active' and a.presenca is null
  from public.appointments a
  join vis v on v.id = a.barber_id
  left join public.services sv on sv.id = a.service_id
  where private.fone_cliente(a.client_phone) is not null;
$function$;

grant execute on function public.clientes_do_negocio(uuid) to anon;
grant execute on function public.historico_cliente(uuid, text) to anon;
grant execute on function public.relatorio_negocio(uuid, date, date) to anon;

-- Relatórios: o visitante vê os números de todos, como o dono (só muda quem conta como dono)
do $m$
declare
  v_def text := pg_get_functiondef('public.relatorio_negocio(uuid,date,date)'::regprocedure);
  v_novo text := replace(v_def,
    'v_dono   boolean := private.is_owner_of(p_business);',
    'v_dono   boolean := private.is_owner_of(p_business) or private.visitante_da_demo(p_business);');
begin
  if v_novo = v_def then
    raise exception 'relatorio_negocio mudou: revisar esta migração';
  end if;
  execute v_novo;
end;
$m$;
