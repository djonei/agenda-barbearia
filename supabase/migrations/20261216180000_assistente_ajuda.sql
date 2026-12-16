-- Assistente da Central de Ajuda: perguntas feitas à IA no painel (Edge Function perguntar-ajuda).
-- Cada pergunta fica registrada (para o dono da plataforma ver o que os clientes perguntam e para limitar o uso).
create table if not exists private.ajuda_ia_perguntas (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  user_id uuid not null,
  perfil text not null check (perfil in ('dono', 'profissional', 'recepcao')),
  pergunta text not null,
  resposta text,
  fontes jsonb,
  created_at timestamptz not null default now()
);
alter table private.ajuda_ia_perguntas enable row level security;
create index if not exists ajuda_ia_perguntas_usuario_dia on private.ajuda_ia_perguntas (user_id, created_at);

comment on table private.ajuda_ia_perguntas is 'Perguntas ao assistente da Central de Ajuda (IA). Gravadas só por ajuda_ia_registrar/ajuda_ia_responder.';

-- Confere quem pergunta, aplica o limite diário e registra a pergunta. Devolve o perfil, que decide
-- quais trechos da ajuda o assistente pode usar. Chamada pela Edge Function com a sessão de quem perguntou.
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
  return jsonb_build_object('id', v_id, 'perfil', v_perfil, 'restantes', limite - v_hoje - 1);
end;
$$;

-- Guarda a resposta dada (só quem fez a pergunta).
create or replace function public.ajuda_ia_responder(p_id uuid, p_resposta text, p_fontes jsonb)
returns void
language sql
security definer
set search_path to ''
as $$
  update private.ajuda_ia_perguntas
  set resposta = left(p_resposta, 4000), fontes = p_fontes
  where id = p_id and user_id = auth.uid();
$$;

revoke all on function public.ajuda_ia_registrar(uuid, text) from public, anon;
revoke all on function public.ajuda_ia_responder(uuid, text, jsonb) from public, anon;
grant execute on function public.ajuda_ia_registrar(uuid, text) to authenticated;
grant execute on function public.ajuda_ia_responder(uuid, text, jsonb) to authenticated;
