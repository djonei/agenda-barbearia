-- Assistente da ajuda com ações: a IA propõe uma mudança (comissão ou regras de agendamento), a proposta fica
-- guardada na pergunta e só é aplicada quando o dono toca em Confirmar (ajuda_ia_executar), que executa
-- exatamente o que foi guardado, conferindo de novo quem confirma.
alter table private.ajuda_ia_perguntas
  add column if not exists acao jsonb,
  add column if not exists acao_confirmada_em timestamptz;

comment on column private.ajuda_ia_perguntas.acao is
  'Mudança proposta pelo assistente: {tipo:"comissao", itens:[{profissional_id, percentual}]} ou {tipo:"regras", antecedencia_minutos, janela_dias, cancelar_ate_horas} (nulo = não muda).';

drop function if exists public.ajuda_ia_responder(uuid, text, jsonb);
create or replace function public.ajuda_ia_responder(p_id uuid, p_resposta text, p_fontes jsonb, p_acao jsonb default null)
returns void
language sql
security definer
set search_path to ''
as $$
  update private.ajuda_ia_perguntas
  set resposta = left(p_resposta, 4000), fontes = p_fontes, acao = p_acao
  where id = p_id and user_id = auth.uid();
$$;

-- Aplica a mudança proposta numa pergunta da própria pessoa. Só o dono do negócio; uma vez só.
create or replace function public.ajuda_ia_executar(p_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  r private.ajuda_ia_perguntas;
  it jsonb;
  n int := 0;
begin
  select * into r from private.ajuda_ia_perguntas where id = p_id and user_id = auth.uid();
  if not found or r.acao is null then
    raise exception 'sem_acao';
  end if;
  if r.acao_confirmada_em is not null then
    raise exception 'ja_feito';
  end if;
  if not private.is_owner_of(r.business_id) then
    raise exception 'acesso_negado';
  end if;

  if r.acao->>'tipo' = 'comissao' then
    for it in select * from jsonb_array_elements(r.acao->'itens') loop
      if not exists (select 1 from public.barbers b where b.id = (it->>'profissional_id')::uuid and b.business_id = r.business_id) then
        raise exception 'profissional_invalido';
      end if;
      insert into public.comissoes (barber_id, percentual, atualizado_em)
      values ((it->>'profissional_id')::uuid, (it->>'percentual')::numeric, now())
      on conflict (barber_id) do update set percentual = excluded.percentual, atualizado_em = now();
      n := n + 1;
    end loop;
  elsif r.acao->>'tipo' = 'regras' then
    update public.businesses set
      antecedencia_minutos = coalesce((r.acao->>'antecedencia_minutos')::int, antecedencia_minutos),
      janela_dias = coalesce((r.acao->>'janela_dias')::int, janela_dias),
      cancelar_ate_horas = coalesce((r.acao->>'cancelar_ate_horas')::int, cancelar_ate_horas)
    where id = r.business_id;
    n := 1;
  else
    raise exception 'acao_invalida';
  end if;

  update private.ajuda_ia_perguntas set acao_confirmada_em = now() where id = p_id;
  return jsonb_build_object('ok', true, 'alterados', n);
end;
$$;

revoke all on function public.ajuda_ia_responder(uuid, text, jsonb, jsonb) from public, anon;
revoke all on function public.ajuda_ia_executar(uuid) from public, anon;
grant execute on function public.ajuda_ia_responder(uuid, text, jsonb, jsonb) to authenticated;
grant execute on function public.ajuda_ia_executar(uuid) to authenticated;
