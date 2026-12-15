-- Vitrine sempre atual: os negócios de demonstração usados nas apresentações (hoje a barbearia-modelo)
-- têm os agendamentos adiantados em semanas inteiras conforme o tempo passa, para a agenda nunca ficar
-- vazia e os clientes não "sumirem". Andar de 7 em 7 dias mantém o dia da semana (domingo segue fechado).
--
-- private.vitrines.referencia = o "hoje" para o qual os dados foram montados. Uma rotina diária (pg_cron)
-- adianta tudo em múltiplos de 7 dias quando a diferença para hoje chega a uma semana.

-- ---------- Avisos push: rotinas internas podem desligar ----------
create or replace function private.avisar_equipe()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_evento text;
begin
  -- Rotinas internas (ex.: vitrine) marcam app.sem_aviso para não disparar avisos
  if current_setting('app.sem_aviso', true) = 'on' then
    return null;
  end if;
  if tg_op = 'INSERT' and new.created_by = 'client' and new.status = 'active' then
    v_evento := 'novo';
  elsif tg_op = 'UPDATE' and old.status = 'active' and new.status = 'cancelled' and new.cancelled_by = 'client' then
    v_evento := 'cancelado';
  elsif tg_op = 'UPDATE' and new.status = 'active' and old.status = 'active'
        and (new.date, new.start_time) is distinct from (old.date, old.start_time)
        and current_setting('app.ator', true) = 'cliente' then
    v_evento := 'remarcado';
  end if;
  if v_evento is null then
    return null;
  end if;
  begin
    perform net.http_post(
      url := 'https://ofmfgrwtrpuoihajenia.supabase.co/functions/v1/avisar-equipe',
      body := jsonb_build_object('id', new.id, 'evento', v_evento),
      headers := jsonb_build_object('Content-Type', 'application/json',
                                    'x-segredo', (select valor from private.config_push where chave = 'segredo'))
    );
  exception when others then
    null; -- aviso é melhor esforço: o agendamento nunca falha por causa dele
  end;
  return null;
end;
$function$;

-- ---------- Vitrines ----------
create table if not exists private.vitrines (
  business_id uuid primary key references public.businesses(id) on delete cascade,
  referencia  date not null
);

insert into private.vitrines (business_id, referencia)
values ('721d55bd-5428-4492-803f-e37b5c4e6d91', '2026-12-14')
on conflict (business_id) do nothing;

-- Adianta os agendamentos das vitrines. p_hoje só existe para teste.
create or replace function private.atualizar_vitrines(p_hoje date default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_hoje date := coalesce(p_hoje, (now() at time zone 'America/Sao_Paulo')::date);
  v record;
  n int;
  qtd int;
  r jsonb := '[]'::jsonb;
begin
  perform set_config('app.sem_aviso', 'on', true);
  for v in select * from private.vitrines for update loop
    n := ((v_hoje - v.referencia) / 7) * 7;
    continue when n <= 0;

    -- Apaga e regrava (a regra de horário sem sobreposição não aceita mover um por um)
    create temp table _vitrine on commit drop as
      select a.* from public.appointments a
      join public.barbers b on b.id = a.barber_id
      where b.business_id = v.business_id;
    delete from public.appointments a using _vitrine t where a.id = t.id;
    update _vitrine set
      date = date + n,
      created_at = created_at + make_interval(days => n),
      presenca_em = presenca_em + make_interval(days => n);
    insert into public.appointments select * from _vitrine;
    get diagnostics qtd = row_count;
    drop table _vitrine;

    update private.vitrines set referencia = referencia + n where business_id = v.business_id;
    r := r || jsonb_build_object('business_id', v.business_id, 'dias', n, 'agendamentos', qtd);
  end loop;
  perform set_config('app.sem_aviso', 'off', true);
  return r;
end;
$$;

revoke all on function private.atualizar_vitrines(date) from public, anon, authenticated;

-- ---------- Rotina diária, 03:15 em Brasília ----------
create extension if not exists pg_cron;
select cron.unschedule(jobid) from cron.job where jobname = 'atualizar-vitrines';
select cron.schedule('atualizar-vitrines', '15 6 * * *', 'select private.atualizar_vitrines()');
