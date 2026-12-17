-- Testes de permissão e de regras de horário, rodados no banco de produção sem deixar rastro:
-- tudo acontece num único bloco que cria um negócio de teste e termina com um erro proposital,
-- o que desfaz todas as alterações. A mensagem final diz quantos testes passaram e quais falharam.
--
-- Rodar: scripts/testar-banco.sh  (precisa de acesso à Management API do Supabase)
-- Sucesso = mensagem "RESULTADO: N de N testes passaram".
do $teste$
declare
  falhas text[] := '{}';
  total int := 0;
  v_biz uuid;
  v_ana uuid;   -- profissional ligada à dona
  v_beto uuid;  -- profissional que vê só a própria agenda
  s_ana uuid;
  s_beto uuid;
  s_barba uuid; -- segundo serviço da Ana (para agendamento com vários serviços)
  v_tok3 uuid;
  v_staff_rec uuid;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
  v_dia date;   -- primeiro dia de segunda a sexta a partir de 2 dias à frente (no máximo 4 dias)
  v_tok uuid;
  v_tok2 uuid;
  v_ag_ana uuid;
  v_n int;
  v_json jsonb;
  v_txt text;
  v_ia uuid;
  v_ia_rec uuid;
  v_ia_aus uuid;
  v_ia_beto uuid;
  v_ia_beto2 uuid;

begin
  perform set_config('app.sem_aviso', 'on', true);  -- nenhum aviso push durante os testes

  ---------------------------------------------------------------------------
  -- Montagem: negócio com dona (Ana) e um profissional (Beto, só a própria agenda)
  ---------------------------------------------------------------------------
  v_biz := private.create_business(jsonb_build_object(
    'slug', 'teste-automatico-' || substr(md5(random()::text), 1, 8),
    'name', 'Teste automático', 'status', 'active', 'owner_email', 'dona@teste.invalid',
    'professionals', jsonb_build_array(
      jsonb_build_object('name', 'Ana', 'slug', 'ana', 'is_owner', true),
      jsonb_build_object('name', 'Beto', 'slug', 'beto')),
    'services', jsonb_build_array(jsonb_build_object('name', 'Corte', 'duration', 30, 'price', 50))));
  update public.businesses set booking_guest = true where id = v_biz;
  select id into v_ana from public.barbers where business_id = v_biz and slug = 'ana';
  select id into v_beto from public.barbers where business_id = v_biz and slug = 'beto';
  insert into public.business_staff (business_id, email, role, agenda_access)
    values (v_biz, 'beto@teste.invalid', 'staff', 'propria');
  update public.barbers set staff_id = (select id from public.business_staff where business_id = v_biz and email = 'beto@teste.invalid')
    where id = v_beto;
  select id into s_ana from public.services where barber_id = v_ana;
  select id into s_beto from public.services where barber_id = v_beto;
  v_dia := v_hoje + 2;
  while extract(dow from v_dia) in (0, 6) loop v_dia := v_dia + 1; end loop;

  -- Agendamento da Ana marcado pela equipe (base para os testes de acesso)
  insert into public.appointments (barber_id, client_name, client_phone, service_id, date, start_time, end_time, created_by)
    values (v_ana, 'Cliente da Ana', '(47) 99999-0001', s_ana, v_dia, '09:00', '09:30', 'barber')
    returning id into v_ag_ana;

  ---------------------------------------------------------------------------
  -- Regras de horário (cliente sem conta, papel anon)
  ---------------------------------------------------------------------------
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);

  total := total + 1;
  begin
    v_tok := public.book_as_guest(v_beto, s_beto, v_dia, '10:00', 'Cliente Teste', '47999990002');
    if v_tok is null then falhas := array_append(falhas, 'agendar horário livre devolveu vazio'); end if;
  exception when others then falhas := array_append(falhas, ('agendar horário livre: ' || sqlerrm));
  end;

  total := total + 1;
  begin
    perform public.book_as_guest(v_beto, s_beto, v_dia, '10:00', 'Outro Cliente', '47999990003');
    falhas := array_append(falhas, 'aceitou dois clientes no mesmo horário');
  exception when others then null;
  end;

  total := total + 1;
  begin
    perform public.book_as_guest(v_beto, s_beto, v_dia, '12:30', 'Outro Cliente', '47999990003');
    falhas := array_append(falhas, 'aceitou horário no almoço (fora do expediente)');
  exception when others then
    if sqlerrm <> 'horario_invalido' then falhas := array_append(falhas, ('almoço: erro inesperado ' || sqlerrm)); end if;
  end;

  total := total + 1;
  begin
    perform public.book_as_guest(v_beto, s_beto, v_dia + 35, '10:00', 'Outro Cliente', '47999990003');
    falhas := array_append(falhas, 'aceitou horário além da janela de 30 dias');
  exception when others then
    if sqlerrm <> 'horario_invalido' then falhas := array_append(falhas, ('janela: erro inesperado ' || sqlerrm)); end if;
  end;

  total := total + 1;
  begin
    perform public.book_as_guest(v_beto, s_beto, v_hoje - 1, '10:00', 'Outro Cliente', '47999990003');
    falhas := array_append(falhas, 'aceitou horário no passado');
  exception when others then null;
  end;

  -- Antecedência maior que a distância até o dia: recusa
  perform set_config('role', 'postgres', true);
  update public.businesses set antecedencia_minutos = (v_dia - v_hoje + 1) * 1440 where id = v_biz;
  perform set_config('role', 'anon', true);
  total := total + 1;
  begin
    perform public.book_as_guest(v_beto, s_beto, v_dia, '16:00', 'Outro Cliente', '47999990003');
    falhas := array_append(falhas, 'ignorou a antecedência mínima do negócio');
  exception when others then
    if sqlerrm <> 'horario_invalido' then falhas := array_append(falhas, ('antecedência: erro inesperado ' || sqlerrm)); end if;
  end;
  perform set_config('role', 'postgres', true);
  update public.businesses set antecedencia_minutos = 60 where id = v_biz;

  -- Ausência bloqueia o horário
  insert into public.blocked_slots (barber_id, date, start_time, end_time, reason) values (v_ana, v_dia, '15:00', '16:00', 'teste');
  perform set_config('role', 'anon', true);
  total := total + 1;
  begin
    perform public.book_as_guest(v_ana, s_ana, v_dia, '15:00', 'Outro Cliente', '47999990003');
    falhas := array_append(falhas, 'aceitou horário durante uma ausência');
  exception when others then
    if sqlerrm <> 'horario_ocupado' then falhas := array_append(falhas, ('ausência: erro inesperado ' || sqlerrm)); end if;
  end;

  -- Intervalo entre atendimentos (15 min depois do corte)
  perform set_config('role', 'postgres', true);
  update public.catalogo_servicos set intervalo_minutos = 15
    where id = (select catalogo_id from public.services where id = s_beto);
  total := total + 1;
  if (select intervalo_minutos from public.services where id = s_beto) <> 15 then
    falhas := array_append(falhas, 'intervalo do catálogo não chegou ao serviço do profissional');
  end if;
  perform set_config('role', 'anon', true);
  v_tok2 := public.book_as_guest(v_beto, s_beto, v_dia, '14:00', 'Cliente Intervalo', '47999990004');
  total := total + 1;
  begin
    perform public.book_as_guest(v_beto, s_beto, v_dia, '14:30', 'Outro Cliente', '47999990003');
    falhas := array_append(falhas, 'aceitou horário dentro do intervalo do atendimento anterior');
  exception when others then null;
  end;
  total := total + 1;
  begin
    perform public.book_as_guest(v_beto, s_beto, v_dia, '14:45', 'Outro Cliente', '47999990003');
  exception when others then falhas := array_append(falhas, ('recusou horário logo após o intervalo: ' || sqlerrm));
  end;

  -- O link do cliente funciona sem login e mostra o preço do serviço
  total := total + 1;
  v_json := public.agendamento_por_token(v_tok);
  if v_json is null or (v_json->>'pode_alterar')::boolean is not true then
    falhas := array_append(falhas, ('link do cliente: ' || coalesce(v_json::text, 'vazio')));
  end if;

  -- Prazo para cancelar: com 168 h de prazo e o horário a no máximo 4 dias, recusa; com 1 h, aceita
  perform set_config('role', 'postgres', true);
  update public.businesses set cancelar_ate_horas = 168 where id = v_biz;
  perform set_config('role', 'anon', true);
  total := total + 1;
  begin
    perform public.cancelar_por_token(v_tok2);
    falhas := array_append(falhas, 'cancelou fora do prazo do negócio');
  exception when others then
    if sqlerrm <> 'nao_pode_alterar' then falhas := array_append(falhas, ('prazo: erro inesperado ' || sqlerrm)); end if;
  end;
  perform set_config('role', 'postgres', true);
  update public.businesses set cancelar_ate_horas = 1 where id = v_biz;
  perform set_config('role', 'anon', true);
  total := total + 1;
  begin
    perform public.cancelar_por_token(v_tok);
  exception when others then falhas := array_append(falhas, ('cancelar dentro do prazo: ' || sqlerrm));
  end;

  -- Vários serviços num agendamento (Corte 30 min R$ 50 com 15 min de intervalo, do catálogo + Barba 30 min R$ 30 com 10):
  -- vale o maior intervalo
  perform set_config('role', 'postgres', true);
  insert into public.services (barber_id, name, duration_minutes, price) values (v_ana, 'Barba', 30, 30) returning id into s_barba;
  update public.catalogo_servicos set intervalo_minutos = 10 where id = (select catalogo_id from public.services where id = s_barba);
  perform set_config('role', 'anon', true);
  total := total + 1;
  begin
    v_tok3 := public.book_as_guest(v_ana, s_ana, v_dia, '10:00', 'Cliente Combo', '47999990005', array[s_barba]);
  exception when others then falhas := array_append(falhas, ('agendar dois serviços: ' || sqlerrm));
  end;
  perform set_config('role', 'postgres', true);
  total := total + 1;
  select count(*) into v_n from public.appointments where token_cliente = v_tok3
    and end_time = '11:00' and fim_ocupado = '11:15' and preco = 80 and servicos_descricao = 'Corte + Barba';
  if v_n <> 1 then
    falhas := array_append(falhas, ('dois serviços: duração, intervalo, preço ou descrição errados: ' || coalesce((
      select concat_ws(' ', end_time, fim_ocupado, preco, servicos_descricao) from public.appointments where token_cliente = v_tok3), 'não gravou')));
  end if;
  perform set_config('role', 'anon', true);
  total := total + 1;
  begin
    perform public.book_as_guest(v_ana, s_ana, v_dia, '10:30', 'Outro Cliente', '47999990003');
    falhas := array_append(falhas, 'aceitou horário dentro de um agendamento com dois serviços');
  exception when others then null;
  end;
  total := total + 1;
  begin
    perform public.book_as_guest(v_ana, s_ana, v_dia, '16:30', 'Outro Cliente', '47999990003', array[s_beto]);
    falhas := array_append(falhas, 'aceitou serviço extra de outro profissional');
  exception when others then
    if sqlerrm <> 'servico_invalido' then falhas := array_append(falhas, ('extra de outro profissional: erro inesperado ' || sqlerrm)); end if;
  end;
  total := total + 1;
  begin
    perform public.book_as_guest(v_ana, s_ana, v_dia, '16:30', 'Outro Cliente', '47999990003', array[s_ana]);
    falhas := array_append(falhas, 'aceitou o mesmo serviço repetido');
  exception when others then null;
  end;
  total := total + 1;
  v_json := public.agendamento_por_token(v_tok3);
  if (v_json#>>'{servico,duracao}')::int <> 60 or (v_json#>>'{servico,preco}')::numeric <> 80 then
    falhas := array_append(falhas, ('link do cliente com dois serviços: ' || (v_json->'servico')::text));
  end if;
  total := total + 1;
  begin
    perform public.remarcar_por_token(v_tok3, v_dia, '16:30');
    perform set_config('role', 'postgres', true);
    if (select end_time from public.appointments where token_cliente = v_tok3) <> '17:30' then
      falhas := array_append(falhas, 'remarcar dois serviços perdeu a duração total');
    end if;
    perform set_config('role', 'anon', true);
  exception when others then falhas := array_append(falhas, ('remarcar dois serviços: ' || sqlerrm));
  end;

  -- Visitante sem login não lê agendamentos nem clientes
  total := total + 1;
  select count(*) into v_n from public.appointments where barber_id in (v_ana, v_beto);
  if v_n <> 0 then falhas := array_append(falhas, 'visitante sem login leu agendamentos'); end if;

  ---------------------------------------------------------------------------
  -- Permissões de quem entra no painel
  ---------------------------------------------------------------------------
  perform set_config('role', 'postgres', true);
  total := total + 1;
  if (select preco from public.appointments where token_cliente = v_tok) <> 50 then
    falhas := array_append(falhas, 'preço não foi gravado no agendamento');
  end if;

  -- Beto (só a própria agenda)
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"beto@teste.invalid","sub":"00000000-0000-0000-0000-0000000000b0"}', true);
  perform set_config('role', 'authenticated', true);

  total := total + 1;
  select count(*) into v_n from public.appointments where barber_id = v_ana;
  if v_n <> 0 then falhas := array_append(falhas, 'profissional leu agendamentos de colega'); end if;

  total := total + 1;
  select count(*) into v_n from public.appointments where barber_id = v_beto;
  if v_n = 0 then falhas := array_append(falhas, 'profissional não vê os próprios agendamentos'); end if;

  total := total + 1;
  update public.appointments set client_name = 'alterado' where id = v_ag_ana;
  get diagnostics v_n = row_count;
  if v_n <> 0 then falhas := array_append(falhas, 'profissional alterou agendamento de colega'); end if;

  total := total + 1;
  v_json := public.relatorio_negocio(v_biz, v_hoje, v_hoje + 30);
  if (v_json->>'profissionais_visiveis')::int <> 1 or (v_json->>'dono')::boolean then
    falhas := array_append(falhas, ('relatório do profissional mostra outros: ' || (v_json->>'profissionais_visiveis')));
  end if;

  total := total + 1;
  begin
    insert into public.comissoes (barber_id, percentual) values (v_beto, 90);
    falhas := array_append(falhas, 'profissional definiu a própria comissão');
  exception when others then null;
  end;

  total := total + 1;
  begin
    perform public.adicionar_acesso_painel(v_biz, 'Intruso', 'intruso@teste.invalid', 'gerenciar_equipe');
    falhas := array_append(falhas, 'profissional criou acesso ao painel');
  exception when others then null;
  end;

  total := total + 1;
  begin
    insert into storage.objects (bucket_id, name) values ('logos', v_biz || '/teste-beto.png');
    falhas := array_append(falhas, 'profissional enviou a logo do negócio');
  exception when others then null;
  end;

  total := total + 1;
  select count(*) into v_n from jsonb_array_elements(public.clientes_do_negocio(v_biz)) c
    where c->>'fone' = private.fone_cliente('(47) 99999-0001');
  if v_n <> 0 then falhas := array_append(falhas, 'profissional vê cliente só de colega na lista de clientes'); end if;

  -- Pessoa de fora
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"estranho@teste.invalid","sub":"00000000-0000-0000-0000-0000000000e0"}', true);
  total := total + 1;
  select count(*) into v_n from public.appointments where barber_id in (v_ana, v_beto);
  if v_n <> 0 then falhas := array_append(falhas, 'pessoa de fora leu agendamentos'); end if;
  total := total + 1;
  select count(*) into v_n from public.my_staff_memberships() where business_id = v_biz;
  if v_n <> 0 then falhas := array_append(falhas, 'pessoa de fora aparece como da equipe'); end if;
  total := total + 1;
  begin
    v_json := public.relatorio_negocio(v_biz, v_hoje, v_hoje + 30);
    if (v_json->>'profissionais_visiveis')::int <> 0 then falhas := array_append(falhas, 'pessoa de fora viu relatório'); end if;
  exception when others then null;
  end;
  total := total + 1;
  begin
    insert into storage.objects (bucket_id, name) values ('logos', v_biz || '/teste-estranho.png');
    falhas := array_append(falhas, 'pessoa de fora enviou a logo do negócio');
  exception when others then null;
  end;

  -- Dona
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"dona@teste.invalid","sub":"00000000-0000-0000-0000-0000000000d0"}', true);
  total := total + 1;
  select count(*) into v_n from public.appointments where barber_id in (v_ana, v_beto);
  if v_n < 3 then falhas := array_append(falhas, ('dona não vê todos os agendamentos: ' || v_n)); end if;

  -- Relatório divide o valor de um atendimento com dois serviços (ontem, marcado pela equipe)
  perform set_config('role', 'postgres', true);
  insert into public.appointments (barber_id, client_name, client_phone, service_id, extras, date, start_time, end_time, created_by)
    values (v_ana, 'Cliente Ontem', '(47) 99999-0006', s_ana, array[s_barba], v_hoje - 1, '09:00', '10:00', 'barber');
  perform set_config('role', 'authenticated', true);
  total := total + 1;
  v_json := public.relatorio_negocio(v_biz, v_hoje - 1, v_hoje - 1);
  if (v_json#>>'{total,faturamento}')::numeric <> 80
     or (select (e->>'faturamento')::numeric from jsonb_array_elements(v_json->'por_servico') e where e->>'nome' = 'Barba') <> 30 then
    falhas := array_append(falhas, ('relatório com dois serviços: ' || (v_json->'por_servico')::text));
  end if;

  total := total + 1;
  begin
    insert into storage.objects (bucket_id, name) values ('logos', v_biz || '/teste-dona.png');
  exception when others then falhas := array_append(falhas, ('dona não conseguiu enviar a logo: ' || sqlerrm));
  end;

  total := total + 1;
  begin
    insert into public.comissoes (barber_id, percentual) values (v_beto, 40);
  exception when others then falhas := array_append(falhas, ('dona não conseguiu definir comissão: ' || sqlerrm));
  end;

  total := total + 1;
  begin
    v_staff_rec := public.adicionar_acesso_painel(v_biz, 'Recepção', 'recepcao@teste.invalid', 'gerenciar_equipe');
  exception when others then falhas := array_append(falhas, ('dona não criou acesso de recepção: ' || sqlerrm));
  end;
  if v_staff_rec is null then
    select id into v_staff_rec from public.business_staff where business_id = v_biz and email = 'recepcao@teste.invalid';
  end if;

  total := total + 1;
  begin
    perform public.remover_acesso_painel((select id from public.business_staff where business_id = v_biz and role = 'owner'));
    falhas := array_append(falhas, 'removeu o acesso da dona');
  exception when others then null;
  end;

  -- Assistente da ajuda: a dona confirma as mudanças propostas (várias de uma vez), uma vez só
  perform set_config('role', 'postgres', true);
  insert into private.ajuda_ia_perguntas (business_id, user_id, perfil, pergunta, acao)
    values (v_biz, '00000000-0000-0000-0000-0000000000d0', 'dono', 'teste', jsonb_build_array(
      jsonb_build_object('tipo', 'comissao', 'itens', jsonb_build_array(jsonb_build_object('profissional', v_beto, 'percentual', 35))),
      jsonb_build_object('tipo', 'regras', 'antecedencia_minutos', null, 'janela_dias', 21, 'cancelar_ate_horas', null),
      jsonb_build_object('tipo', 'criar_servico', 'nome', 'Barba teste', 'preco', 30, 'duracao', 20, 'intervalo', 5,
        'descricao', null, 'profissionais', jsonb_build_array(v_beto)),
      jsonb_build_object('tipo', 'horario_atendimento', 'profissional', v_beto, 'dias', jsonb_build_array(
        jsonb_build_object('dia', 6, 'atende', true, 'manha', jsonb_build_array('08:00', '12:00'), 'tarde', null, 'grade', 20)))))
    returning id into v_ia;
  insert into private.ajuda_ia_perguntas (business_id, user_id, perfil, pergunta, acao)
    values (v_biz, '00000000-0000-0000-0000-0000000000c0', 'recepcao', 'teste',
      jsonb_build_array(jsonb_build_object('tipo', 'regras', 'janela_dias', 60)))
    returning id into v_ia_rec;
  insert into private.ajuda_ia_perguntas (business_id, user_id, perfil, pergunta, acao)
    values (v_biz, '00000000-0000-0000-0000-0000000000c0', 'recepcao', 'teste',
      jsonb_build_array(jsonb_build_object('tipo', 'criar_ausencia', 'profissionais', jsonb_build_array(v_ana, v_beto),
        'data_inicio', v_dia + 7, 'data_fim', v_dia + 8, 'dia_inteiro', true, 'inicio', null, 'fim', null, 'motivo', 'Folga')))
    returning id into v_ia_aus;
  insert into private.ajuda_ia_perguntas (business_id, user_id, perfil, pergunta, acao)
    values (v_biz, '00000000-0000-0000-0000-0000000000b0', 'profissional', 'teste', jsonb_build_array(
      jsonb_build_object('tipo', 'horario_atendimento', 'profissional', v_beto, 'dias', jsonb_build_array(
        jsonb_build_object('dia', 0, 'atende', true, 'manha', null, 'tarde', jsonb_build_array('14:00', '18:00'), 'grade', null)))))
    returning id into v_ia_beto;
  insert into private.ajuda_ia_perguntas (business_id, user_id, perfil, pergunta, acao)
    values (v_biz, '00000000-0000-0000-0000-0000000000b0', 'profissional', 'teste', jsonb_build_array(
      jsonb_build_object('tipo', 'horario_atendimento', 'profissional', v_ana, 'dias', jsonb_build_array(
        jsonb_build_object('dia', 0, 'atende', true, 'manha', null, 'tarde', jsonb_build_array('14:00', '18:00'), 'grade', null)))))
    returning id into v_ia_beto2;
  perform set_config('role', 'authenticated', true);
  total := total + 1;
  begin
    perform public.ajuda_ia_executar(v_ia);
    if (select percentual from public.comissoes where barber_id = v_beto) <> 35
       or (select janela_dias from public.businesses where id = v_biz) <> 21
       or not exists (select 1 from public.services s join public.catalogo_servicos c on c.id = s.catalogo_id
                      where s.barber_id = v_beto and c.name = 'Barba teste' and s.active and s.price = 30)
       or not exists (select 1 from public.barber_schedules where barber_id = v_beto and day_of_week = 6 and active
                      and morning_active and not afternoon_active and morning_start = '08:00' and slot_duration_minutes = 20) then
      falhas := array_append(falhas, 'assistente: mudanças confirmadas pela dona não foram todas gravadas');
    end if;
  exception when others then falhas := array_append(falhas, ('assistente: dona não confirmou as mudanças: ' || sqlerrm));
  end;
  total := total + 1;
  begin
    perform public.ajuda_ia_executar(v_ia);
    falhas := array_append(falhas, 'assistente: executou a mesma mudança duas vezes');
  exception when others then null;
  end;
  total := total + 1;
  begin
    perform public.ajuda_ia_executar(v_ia_rec);
    falhas := array_append(falhas, 'assistente: executou mudança proposta a outra pessoa');
  exception when others then null;
  end;

  -- Recepção (gerencia a agenda da equipe, não vê faturamento nem administra acessos)
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"recepcao@teste.invalid","sub":"00000000-0000-0000-0000-0000000000c0"}', true);
  total := total + 1;
  update public.appointments set client_name = 'Cliente da Ana (remarcado)' where id = v_ag_ana;
  get diagnostics v_n = row_count;
  if v_n <> 1 then falhas := array_append(falhas, 'recepção não consegue gerenciar a agenda da equipe'); end if;

  total := total + 1;
  v_json := public.relatorio_negocio(v_biz, v_hoje, v_hoje + 30);
  if (v_json->>'profissionais_visiveis')::int <> 0 then falhas := array_append(falhas, 'recepção vê faturamento'); end if;

  total := total + 1;
  select count(*) into v_n from public.comissoes where barber_id = v_beto;
  if v_n <> 0 then falhas := array_append(falhas, 'recepção vê comissão'); end if;

  total := total + 1;
  begin
    perform public.remover_acesso_painel(v_staff_rec);
    falhas := array_append(falhas, 'recepção removeu acesso ao painel');
  exception when others then null;
  end;

  total := total + 1;
  begin
    insert into storage.objects (bucket_id, name) values ('logos', v_biz || '/teste-recepcao.png');
    falhas := array_append(falhas, 'recepção enviou a logo do negócio');
  exception when others then null;
  end;

  total := total + 1;
  begin
    perform public.ajuda_ia_executar(v_ia_rec);
    falhas := array_append(falhas, 'assistente: recepção alterou as regras do negócio');
  exception when others then null;
  end;
  total := total + 1;
  begin
    perform public.ajuda_ia_executar(v_ia_aus);
    select count(*) into v_n from public.blocked_slots where barber_id in (v_ana, v_beto) and date between v_dia + 7 and v_dia + 8 and all_day;
    if v_n <> 4 then falhas := array_append(falhas, ('assistente: ausência da recepção gravou ' || v_n || ' dias em vez de 4')); end if;
  exception when others then falhas := array_append(falhas, ('assistente: recepção não lançou ausência: ' || sqlerrm));
  end;

  -- Beto pelo assistente: altera o próprio horário, não o da colega
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"beto@teste.invalid","sub":"00000000-0000-0000-0000-0000000000b0"}', true);
  total := total + 1;
  begin
    perform public.ajuda_ia_executar(v_ia_beto);
  exception when others then falhas := array_append(falhas, ('assistente: profissional não alterou o próprio horário: ' || sqlerrm));
  end;
  total := total + 1;
  begin
    perform public.ajuda_ia_executar(v_ia_beto2);
    falhas := array_append(falhas, 'assistente: profissional alterou o horário da colega');
  exception when others then null;
  end;
  perform set_config('role', 'postgres', true);
  if (select janela_dias from public.businesses where id = v_biz) <> 21 then
    falhas := array_append(falhas, 'assistente: regras mudaram sem o dono');
  end if;

  ---------------------------------------------------------------------------
  -- Histórico das configurações
  ---------------------------------------------------------------------------
  perform set_config('role', 'postgres', true);
  total := total + 1;
  select count(*) into v_n from private.historico_config where business_id = v_biz and origem = 'assistente' and area = 'regras';
  if v_n = 0 then falhas := array_append(falhas, 'histórico: mudança pelo assistente não ficou marcada'); end if;

  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"dona@teste.invalid","sub":"00000000-0000-0000-0000-0000000000d0"}', true);
  delete from private.historico_config where business_id = v_biz;
  perform set_config('role', 'authenticated', true);
  perform set_config('app.origem', '', true);
  update public.businesses set janela_dias = 45 where id = v_biz;
  update public.businesses set janela_dias = 45 where id = v_biz;  -- salvar sem mudar nada
  update public.catalogo_servicos set price = 55 where id = (select catalogo_id from public.services where id = s_beto);
  insert into public.comissoes (barber_id, percentual) values (v_ana, 30)
    on conflict (barber_id) do update set percentual = excluded.percentual;
  update public.barber_schedules set morning_start = '08:30' where barber_id = v_beto and day_of_week = 2;
  perform set_config('role', 'postgres', true);

  total := total + 1;
  select count(*) into v_n from private.historico_config
    where business_id = v_biz and area = 'regras' and quem_nome = 'Ana' and (antes ->> 'janela_dias') = '21' and (depois ->> 'janela_dias') = '45';
  if v_n <> 1 then falhas := array_append(falhas, ('histórico: regra alterada pela dona registrou ' || v_n || ' vez(es)')); end if;
  total := total + 1;
  select count(*) into v_n from private.historico_config where business_id = v_biz and tabela = 'services';
  if v_n <> 0 then falhas := array_append(falhas, 'histórico: cascata do catálogo para os serviços foi registrada'); end if;
  total := total + 1;
  select count(*) into v_n from private.historico_config where business_id = v_biz and tabela = 'catalogo_servicos';
  if v_n <> 1 then falhas := array_append(falhas, ('histórico: preço do catálogo registrou ' || v_n || ' vez(es)')); end if;

  total := total + 1;
  select jsonb_array_length(public.historico_config(v_biz, v_hoje, v_hoje)) into v_n;
  if v_n < 4 then falhas := array_append(falhas, ('histórico: dona vê só ' || v_n || ' mudanças')); end if;

  -- Beto vê só o que diz respeito a ele (o horário dele), não regras nem a comissão da Ana
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"beto@teste.invalid","sub":"00000000-0000-0000-0000-0000000000b0"}', true);
  total := total + 1;
  v_json := public.historico_config(v_biz, v_hoje, v_hoje);
  if jsonb_array_length(v_json) <> 1 or v_json -> 0 ->> 'area' <> 'horarios' then
    falhas := array_append(falhas, ('histórico: profissional vê ' || jsonb_array_length(v_json) || ' mudanças em vez de só a dele'));
  end if;

  -- Recepção não vê o histórico
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"recepcao@teste.invalid","sub":"00000000-0000-0000-0000-0000000000c0"}', true);
  total := total + 1;
  begin
    perform public.historico_config(v_biz, v_hoje, v_hoje);
    falhas := array_append(falhas, 'histórico: recepção leu o histórico');
  exception when others then null;
  end;

  -- Suporte editando o painel do cliente fica registrado; as páginas da plataforma (funções admin_*) não
  perform set_config('request.jwt.claims', jsonb_build_object('role', 'authenticated', 'email', 'suporte@teste.invalid',
    'sub', (select user_id from private.platform_admins limit 1))::text, true);
  perform set_config('role', 'authenticated', true);
  update public.businesses set janela_dias = 50 where id = v_biz;
  perform public.admin_salvar_logos(v_biz, array['https://teste.invalid/logo.png']);
  perform set_config('role', 'postgres', true);
  total := total + 1;
  select count(*) into v_n from private.historico_config
    where business_id = v_biz and (depois ->> 'janela_dias') = '50' and quem_nome = 'Suporte meunegocio.vip';
  if v_n <> 1 then falhas := array_append(falhas, 'histórico: mudança do suporte no painel não foi registrada'); end if;
  total := total + 1;
  select count(*) into v_n from private.historico_config where business_id = v_biz and depois ? 'logo_url';
  if v_n <> 0 then falhas := array_append(falhas, 'histórico: página da plataforma (admin_salvar_logos) foi registrada'); end if;

  ---------------------------------------------------------------------------
  -- Avisos no celular: preferências de cada pessoa (de quem e quais)
  ---------------------------------------------------------------------------
  perform set_config('role', 'postgres', true);
  insert into public.push_inscricoes (business_id, email, endpoint, p256dh, auth) values
    (v_biz, 'dona@teste.invalid', 'https://teste.invalid/dona', 'x', 'x'),
    (v_biz, 'beto@teste.invalid', 'https://teste.invalid/beto', 'x', 'x'),
    (v_biz, 'recepcao@teste.invalid', 'https://teste.invalid/recepcao', 'x', 'x');
  select id into v_tok from public.appointments where barber_id = v_beto order by date, start_time limit 1;
  v_txt := (select valor from private.config_push where chave = 'segredo');

  total := total + 1;
  v_n := jsonb_array_length(public.dados_aviso_equipe(v_tok, v_txt, 'novo') -> 'inscricoes');
  if v_n <> 3 then falhas := array_append(falhas, ('avisos: padrão deveria avisar dona, recepção e Beto, avisou ' || v_n)); end if;

  -- Dona: só os meus; Beto: sem cancelamento e pede "equipe" (não vale: ele só vê a própria agenda)
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"dona@teste.invalid","sub":"00000000-0000-0000-0000-0000000000d0"}', true);
  perform set_config('role', 'authenticated', true);
  perform public.salvar_avisos(v_biz, 'meus', null);
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"beto@teste.invalid","sub":"00000000-0000-0000-0000-0000000000b0"}', true);
  v_json := public.salvar_avisos(v_biz, 'equipe', array['novo', 'remarcado']);
  perform set_config('role', 'postgres', true);

  total := total + 1;
  v_n := jsonb_array_length(public.dados_aviso_equipe(v_tok, v_txt, 'novo') -> 'inscricoes');
  if v_n <> 2 then falhas := array_append(falhas, ('avisos: dona com "só os meus" ainda recebe da equipe (' || v_n || ')')); end if;
  total := total + 1;
  v_n := jsonb_array_length(public.dados_aviso_equipe(v_tok, v_txt, 'cancelado') -> 'inscricoes');
  if v_n <> 1 then falhas := array_append(falhas, ('avisos: Beto desligou cancelamento e ainda recebe (' || v_n || ')')); end if;
  total := total + 1;
  v_n := jsonb_array_length(public.dados_aviso_equipe(v_ag_ana, v_txt, 'novo') -> 'inscricoes');
  if v_n <> 2 then falhas := array_append(falhas, ('avisos: agendamento da Ana deveria avisar Ana e recepção, avisou ' || v_n)); end if;
  total := total + 1;
  if (v_json ->> 'equipe')::boolean then falhas := array_append(falhas, 'avisos: profissional sem acesso à equipe ficou recebendo os da equipe'); end if;

  -- Pelo assistente: Beto volta a receber cancelamentos
  perform set_config('role', 'postgres', true);
  insert into private.ajuda_ia_perguntas (business_id, user_id, perfil, pergunta, acao)
    values (v_biz, '00000000-0000-0000-0000-0000000000b0', 'profissional', 'teste', jsonb_build_array(
      jsonb_build_object('tipo', 'meus_avisos', 'escopo', null, 'eventos', jsonb_build_array('novo', 'cancelado', 'remarcado'))))
    returning id into v_ia;
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"beto@teste.invalid","sub":"00000000-0000-0000-0000-0000000000b0"}', true);
  perform set_config('role', 'authenticated', true);
  total := total + 1;
  begin
    perform public.ajuda_ia_executar(v_ia);
    perform set_config('role', 'postgres', true);
    if (select cardinality(avisos_eventos) from public.business_staff where business_id = v_biz and email = 'beto@teste.invalid') <> 3 then
      falhas := array_append(falhas, 'avisos: assistente não religou os cancelamentos do Beto');
    end if;
  exception when others then falhas := array_append(falhas, ('avisos: assistente falhou: ' || sqlerrm));
  end;

  -- Pessoa de fora não grava preferência
  perform set_config('request.jwt.claims', '{"role":"authenticated","email":"estranho@teste.invalid","sub":"00000000-0000-0000-0000-0000000000e0"}', true);
  perform set_config('role', 'authenticated', true);
  total := total + 1;
  begin
    perform public.salvar_avisos(v_biz, 'meus', null);
    falhas := array_append(falhas, 'avisos: pessoa de fora gravou preferência');
  exception when others then null;
  end;

  perform set_config('role', 'postgres', true);
  raise exception 'RESULTADO: % de % testes passaram.%', total - coalesce(array_length(falhas, 1), 0), total,
    case when array_length(falhas, 1) is null then '' else ' FALHAS: ' || array_to_string(falhas, ' | ') end;
end
$teste$;
