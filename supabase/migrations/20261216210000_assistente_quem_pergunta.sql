-- Assistente: o registro da pergunta devolve também o profissional ligado ao login e o acesso à agenda,
-- para o assistente só oferecer o que a pessoa pode fazer (o banco confere de novo ao executar).
drop function if exists private.hora_ok(text);

create or replace function public.ajuda_ia_registrar(p_business uuid, p_pergunta text)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  m record;
  v_perfil text;
  v_hoje int;
  v_id uuid;
  limite constant int := 30;
begin
  if auth.uid() is null then
    raise exception 'sem_login';
  end if;
  select * into m from public.my_staff_memberships() x where x.business_id = p_business limit 1;
  if not found then
    raise exception 'acesso_negado';
  end if;
  if coalesce(length(trim(p_pergunta)), 0) = 0 or length(p_pergunta) > 500 then
    raise exception 'pergunta_invalida';
  end if;

  select count(*) into v_hoje from private.ajuda_ia_perguntas
  where user_id = auth.uid() and created_at >= date_trunc('day', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
  if v_hoje >= limite then
    return jsonb_build_object('limite', true);
  end if;

  v_perfil := case when m.role = 'owner' then 'dono' when m.barber_id is not null then 'profissional' else 'recepcao' end;
  insert into private.ajuda_ia_perguntas (business_id, user_id, perfil, pergunta)
  values (p_business, auth.uid(), v_perfil, trim(p_pergunta))
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'perfil', v_perfil, 'restantes', limite - v_hoje - 1,
    'profissional', m.barber_id, 'acesso', m.agenda_access);
end;
$$;
