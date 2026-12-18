# meunegocio.vip — contexto para o Claude

SaaS multi-negócio de agendamento online (barbearias, manicures, salões, estética, sobrancelha) em Brusque/SC.
Cada negócio tem um site em `/<slug>` (ou domínio próprio) e um painel em `/<slug>/admin`.
Venda: prospecção no Google → demo com a marca do prospect → robô de WhatsApp (`robo-whatsapp/`, roda no PC do dono).

## Stack e publicação
- Next.js 16 (webpack), React 19, Tailwind v4. Domínio próprio é roteado em `src/proxy.ts`.
- Supabase, projeto `ofmfgrwtrpuoihajenia` (sa-east-1). Migrações em `supabase/migrations/`.
- A Vercel publica a `main` em produção (www.meunegocio.vip). O dono autorizou publicar na `main`:
  commit no branch de trabalho, push no branch e em `main`, depois esperar o deploy de produção terminar.
- `vercel.json` desliga as publicações de teste dos branches `claude/...` (cada push gerava 2 publicações; o plano
  gratuito tem 100 por dia). Em sessão nova, se o branch ainda gerar publicação de teste, incluir o nome exato dele lá.
- Antes de publicar: `npx tsc --noEmit`, `npx eslint <arquivos alterados>`, `npm test`, `npm run build`.
  Mudou permissão, agendamento ou regra no banco: `npm run test:banco` (45 testes em `supabase/tests/`, tudo desfeito
  no fim; sucesso = "RESULTADO: N de N"). Teste novo no banco: `falhas := array_append(falhas, '...')`, nunca `falhas || '...'`.
  Dívida de lint antiga (ignorar): set-state-in-effect na agenda (~linha 140), ausencias, servicos, equipe, booking-flow;
  variáveis não usadas DAY_NAMES/services/schedules na agenda.
- **Não abrir página no navegador para conferir o front** (nem o integrado nem o Chrome) depois de implementar: gasta
  tokens e o Djonei confere ele mesmo. Se for estritamente necessário, pedir antes; abrir para conferir só quando ele pedir.
  (Vale para conferência de tela; capturas dos vídeos de ajuda e a leitura do Instagram na skill revisar-prospect seguem como estão.)

## Central de Ajuda (obrigatório)
- Toda funcionalidade do painel **adicionada, alterada ou removida** que quem usa o painel percebe (tela, botão, texto,
  regra, permissão, quem vê o quê, ou configuração do painel que muda o site do cliente) atualiza a ajuda **na mesma
  publicação**, artigos e vídeos: usar a skill `ajuda-do-painel` (`.claude/skills/ajuda-do-painel/SKILL.md`), a porta
  de entrada única, antes de publicar. Ela decide se algum vídeo precisa ser criado, refeito ou retirado; a skill
  `video-de-ajuda` produz e publica. Mudança só interna não precisa.
- Tela nova no painel ganha artigo e o "?" (`AtalhoAjuda`); `tests/ajuda-cobertura.test.ts` falha se faltar.
- Vídeos (9:16, voz Thalita) ficam no Backblaze B2, bucket público `meunegocio-ajuda` (desde 17/12/2026; antes, YouTube).
  Chave só desse bucket em `C:\Users\DSch05\backblaze-meunegocio.txt`: mesmas regras da chave da OpenAI. Publicar e
  apagar: `.claude/skills/video-de-ajuda/scripts/publicar.py`. Artigo: `videos` (vários por tela), cada um com `arquivo` (`<nome>-<impressão>`).
- Capturas dos vídeos: navegador integrado do app, logado com a conta de vídeos `djoneis+videos@gmail.com` (dona só da
  `barbearia-modelo`, ligada ao profissional Thiago e aparece como "Thiago"); nunca com a conta pessoal do Djonei (administrador da plataforma).
- Trava: `cobre` + `conferido` de cada vídeo; `tests/ajuda-videos.test.ts` falha quando o texto coberto muda ou aparece
  seção nova sem a decisão (`SECOES_CONHECIDAS`). Vídeos são gravados, publicados e ligados ao artigo
  sem pedir "ok" (o Djonei valida depois); o que não deu para gravar fica nas listas de /clientes
  (`refazer: '<motivo>'` ou `src/conteudo/ajuda/videos-a-gravar.ts`).
- Na entrega, listar ao Djonei os artigos e seções alterados e os vídeos afetados com a decisão de cada um.

## Assistente da ajuda (obrigatório)
- O assistente (painel → Ajuda → **Perguntar**) explica e também **faz** as configurações pela conversa, com cartão
  de **Confirmar**. Toda mudança que cria, altera ou remove uma configuração do painel (campo, opção, limite,
  permissão, tela que grava no banco) atualiza o catálogo **na mesma publicação**: usar a skill `acoes-do-assistente`
  (`.claude/skills/acoes-do-assistente/SKILL.md`). `tests/assistente-acoes.test.ts` falha se uma gravação do painel
  não estiver no catálogo (`supabase/functions/perguntar-ajuda/acoes.ts`) nem em `FORA_DO_ASSISTENTE` com motivo.
- Executor: `ajuda_ia_executar` (security invoker, um ramo por ação); retrato: `assistente_contexto`.

## Banco de dados
- Acesso pela Management API: `POST https://api.supabase.com/v1/projects/ofmfgrwtrpuoihajenia/database/query`
  com corpo `{"query": "..."}` (a credencial é injetada pelo ambiente; só o último comando devolve resultado).
- Testar migração com rollback antes: `begin; <migração>; DO $t$ ... raise exception 'RESULTADO %', r; $t$; rollback;`
- Aplicar: `begin; <migração>; insert into supabase_migrations.schema_migrations(version,name,statements) values (...); commit;` e conferir.
- Negócio de demonstração: `barbearia-modelo` (id `721d55bd-5428-4492-803f-e37b5c4e6d91`); profissionais Bruno, Lucas, Rafael (dono), Thiago.
  Os ~694 agendamentos dele são dados de demonstração.

## Segurança
- Nunca ler/coletar segredos existentes (senha SMTP, chaves Resend, segredos das funções). Chave nova vem do dono por canal próprio.
- Chaves VAPID privadas ficam só em `private.config_push` no banco. Nunca commitar segredos.
- Chave da OpenAI (geração de ícones, chave `meunegocio-icones` criada pelo dono em 15/12/2026): fica só em
  `C:\Users\DSch05\openai-meunegocio.txt`. Usar dentro de comandos, sem exibir, copiar ou commitar.
- `token_cliente` (link do cliente) dá poder de cancelar/remarcar: não expor a outros profissionais.
- Chave do Google Places (coleta das fichas de prospecção, "Maps Platform API Key", restrita à Places API New):
  fica só em `C:\Users\DSch05\google-places.txt`. Mesmas regras da chave da OpenAI.

## Já entregue (dez/2026)
- Avisos push para a equipe (Edge Function `avisar-equipe`, `public/sw.js`, `src/components/admin/avisos-push.tsx`); clique abre o agendamento.
  Preferência por pessoa (17/12/2026, Agenda → Avisos → Configurar): `business_staff.avisos_escopo` ('meus'/'equipe'; nulo = dono e gerenciar_equipe recebem da equipe) e `avisos_eventos` (novo/cancelado/remarcado); `meus_avisos`/`salvar_avisos`; filtro em `dados_aviso_equipe(..., p_evento)` via `private.avisos_da_equipe`.
- Remarcar no painel e link do cliente `/<slug>/meu-horario/<token>` (ver, cancelar, remarcar, salvar na agenda).
- Catálogo de serviços do negócio (`catalogo_servicos`) com preço/duração próprios por profissional; cliente pode agendar por serviço com "qualquer profissional".
- Serviços do profissional dentro do cadastro dele (Equipe → profissional).
- Presença: todo agendamento é considerado atendido; o profissional marca só a falta (`appointments.presenca = 'faltou'`).
  A falta libera o horário para encaixe (card dividido como o cancelado); desfazer é recusado se o horário já foi reaproveitado.
- Lista de clientes (painel → Clientes): cliente = telefone só com dígitos (`private.fone_cliente`), calculado dos agendamentos
  por `clientes_do_negocio` / `historico_cliente`; observação em `clientes_observacoes` (só via `salvar_observacao_cliente`).
  Cada um vê só o que `pode_gerenciar_agenda` permite. Situação: novo / frequente / atrasado (>1,5× intervalo, mín. 14d) /
  sumiu (>2× intervalo, mín. 30d; 60d com 1 visita), só sem horário marcado. Botão de WhatsApp com mensagem pronta.
- `appointments.preco`: preço do serviço gravado no agendamento por trigger (o app não altera; muda só se o serviço mudar).
- Acesso de suporte: o administrador da plataforma (`private.platform_admins`) entra no painel de qualquer negócio
  como dono (funções `is_owner_of`, `is_staff_of`, `pode_gerenciar_agenda` etc. incluem `is_platform_admin()`);
  `my_staff_memberships` devolve os demais negócios com `suporte = true` e o painel mostra o selo "Suporte".
  Não entra em `business_staff`: não aparece na equipe nem recebe avisos push.
- Recepção e outros acessos (Equipe → "Recepção e outros acessos"): `business_staff` sem profissional ligado,
  com `nome`; criado por `adicionar_acesso_painel`, removido por `remover_acesso_painel`. Acesso sempre à agenda
  da equipe (ver ou gerenciar). Não aparece na agenda/site e não conta no limite do plano.
- Relatórios (painel → Relatórios): `relatorio_negocio(negócio, de, até)`; faturamento = soma de `appointments.preco`
  dos atendidos. Dono vê tudo; profissional vê só os próprios números; recepção não vê.
  Comissão: percentual em `comissoes` (por profissional, só o dono altera), editado em Equipe → profissional.
- Regras de agendamento por negócio (Meu site → Regras): `businesses.antecedencia_minutos` (60), `janela_dias` (30),
  `cancelar_ate_horas` (1); `private.regras_do_profissional`; usadas em `validar_horario_cliente` (folga de 15 min),
  `cancelar_por_token`, `remarcar_por_token`, `agendamento_por_token` e no guard (cliente com conta). Front: `calculateAvailableSlots`.
- Intervalo entre atendimentos: `catalogo_servicos.intervalo_minutos` → copiado para `services`; `appointments.fim_ocupado`
  (fim + intervalo, por trigger) é o que a regra de não sobrepor e `get_busy_ranges` usam. Cliente vê o `end_time`.
- Aviso de feriados (Agenda, só para quem gerencia a equipe): `src/lib/feriados.ts` (nacionais + Carnaval/Corpus Christi,
  sem estaduais/municipais) e `src/components/admin/aviso-feriado.tsx`. Próximo feriado em até 21 dias com alguém atendendo
  e sem bloqueio de dia inteiro → "Fechar o dia" (cria `blocked_slots` all_day) ou "Vamos abrir" (guardado no navegador).
- Vários serviços num agendamento: `appointments.service_id` (principal) + `extras uuid[]` (até 4, mesmo profissional).
  Banco soma preço e duração, usa o maior intervalo e grava `servicos_descricao` ("Corte + Barba", só com extras);
  front usa `nomeDosServicos()` (`src/lib/servicos.ts`). `book_as_guest`/`validar_horario_cliente` têm `p_extras`.
  Sem extras no modo "qualquer profissional"; remarcar com extras fica com o mesmo profissional.
- Menu do painel (`admin-shell.tsx`, `NAV`): Agenda · Gerencial (Clientes, Relatórios, Ausências) · Administrativo
  (Serviços, Equipe) · Meu site. Computador: grupos em acordeão; celular: barra com 4 itens e o grupo abre um painel de baixo.
  Recepção não vê Relatórios (`semRelatorios`). Ausências (`/admin/ausencias`): filtros de período, profissional e motivo.
- A `barbearia-modelo` é a vitrine das apresentações: sem a faixa de demonstração (`VITRINES` em `src/lib/business.ts`).
- Vitrine sempre atual: `private.vitrines` (negócio, `referencia`) + `private.atualizar_vitrines()` rodando todo dia
  03:15 (pg_cron `atualizar-vitrines`): adianta os agendamentos da vitrine em semanas inteiras (apaga e regrava, mesmos ids/tokens).
  `app.sem_aviso = 'on'` na sessão faz `avisar_equipe` não disparar push (usar em rotinas e cargas de dados).
- A `barbearia-modelo` ganhou histórico de demonstração (jun–dez/2026, ~4.400 agendamentos, 781 clientes).
  Ao gerar dados de demonstração, inserir agendamentos ativos como `created_by='barber'` e trocar depois: insert com
  `created_by='client'` dispara aviso push.
- Logo do negócio (Meu site → Logo, só o dono): envia PNG/JPG/WebP até 5 MB, o app reduz para 1000×500 e grava PNG
  no bucket público `logos` (`<business_id>/<arquivo>.png`, só o dono grava: `private.dono_da_pasta`); salva em
  `businesses.logo_url`. Também escolhe entre `logo_options` ou as logos geradas (`logo_url` nulo + `logo_variant`).
  A prévia do link (`opengraph-image.tsx`) já lê a logo pelo endereço. Central de Ajuda: `src/conteudo/ajuda/`.
- Ícone do app (tela inicial do celular e aba): `/<slug>/app-icon` usa `businesses.icone_url` (ou a inicial na cor do
  negócio); `appIconPath` põe a versão no endereço para o celular buscar o novo. Em /clientes, "Gerar ícone do app" chama
  a Edge Function `gerar-icone` (OpenAI `gpt-image-2`, segredo `OPENAI_API_KEY` no Supabase, só admin da plataforma):
  3 opções em `logos/<id>/icone-*.png` → `icone_opcoes`, escolhe uma (tema escuro → fundo escuro; claro → fundo na cor).
  O dono troca em Meu site → Ícone do app ou envia o próprio (quadrado, mín. 512 px; `src/lib/icone-app.ts`).
  O teste do banco (`scripts/testar-banco.sh`) precisa de jq e da credencial da Management API (só nas sessões na nuvem).
- Assistente da ajuda (painel → Ajuda → botão **Perguntar** em todas as telas da Ajuda): Edge Function `perguntar-ajuda`
  (OpenAI: o "mini" mais novo de `/v1/models`; `gpt-5-mini` foi aposentado; mesmo segredo `OPENAI_API_KEY`), lê a ajuda
  inteira de `/api/ajuda?perfil=` (`src/lib/ajuda/texto-ia.ts`) e o retrato do negócio (`assistente_contexto`).
  `ajuda_ia_registrar` confere acesso, define o perfil e limita 30 perguntas/pessoa/dia; tudo em `private.ajuda_ia_perguntas`
  (motivo de falha gravado como "ERRO ..." na resposta). Ações com confirmação: ver "Assistente da ajuda (obrigatório)".

- Demo pela Prospecção (16/12/2026): a ficha (`prospects.demo_ficha`) é montada numa sessão com o Claude, em lotes
  de até 30: Google Places (endereço, horários, WhatsApp, 5 avaliações → frase, profissionais, especialidades) + leitura
  do Instagram no Chrome do dono (só ler, devagar): cores, descrição da logo real (`logo.referencia`) e link da bio.
  Quem já usa sistema de agendamento (App Barber, CashBarber, Trinks etc., no site do Google ou no link da bio) vira
  `website_kind='concorrente'`, não ganha ficha e é excluído (vai para Encerrados → Excluídos, com a prova na nota); quem atende só por ordem de chegada sai da prospecção.
  Ficha pronta = tem `conferida_em`. Tela (17/12/2026) organizada por "de quem é a vez" (`grupoDoProspect` em
  `src/lib/prospeccao.ts`; no computador, barra lateral): **Sua vez** (Pronto para demo → Gerar demo; Aguardando revisão →
  Liberar para o robô / Refazer logo; Com você; fase que o robô não toca; subfiltros Sem WhatsApp e **Ver depois**:
  qualquer cartão de Sua vez deixado para depois, `prospects.ver_depois_em`, `naListaVerDepois`; a marca sai sozinha quando o
  cartão anda: fase, robô ou conversa, trigger `private.limpar_ver_depois`). Detalhes do cartão mostram a ficha (`ficha-da-demo.tsx`, só leitura) · **Com o robô** (`comRobo`) · **Fichas em preparo**
  (sem ficha; some quando a fila acaba) · **Encerrados** (Cliente, Perdido, Excluídos) · Todos. Abriram a demo é uma caixa de marcar.
  As fichas são montadas pela skill `revisar-prospect` na tarefa agendada `fichas-da-prospeccao` (dias úteis 14h, 50 por vez,
  pedidos do botão Pedir ficha primeiro).
  Gerar demo: `admin_criar_demo` (negócio, profissionais, catálogo, horários) → nomes de site da página Como funciona
  (`candidatosDeDominio` + `/api/dominio`, 3 livres → `admin_salvar_dominios`; Refazer logo completa se faltar) → Edge Function `gerar-logo`
  (`gpt-image-2.6-flare`, o único com fundo transparente; 2 opções) → a página corta as sobras e grava em
  `logos/<id>/logo-*.png` (`admin_salvar_logos`, usa a 1ª) → ícone (`gerar-icone`). Código: `src/lib/demo-prospect.ts`.
  Desde 17/12/2026 tudo isso roda **no servidor** (as funções respondem 202 e terminam com `EdgeRuntime.waitUntil`, corte com
  imagescript): a página só acompanha `prospects.imagens_estado/_erro/_desde`. Trava: sem `logo_options` e `icone_url` a demo
  não vai para o robô (trigger `private.travar_demo_sem_imagens`, filtro no robô, selo "Sem imagens").
  Fila no servidor: Gerar demo só chama `admin_pedir_demo` (estado 'fila'); a Edge Function `fila-demos` (sem JWT; chamada pela
  página, pelo fim de gerar-logo/gerar-icone e pelo pg_cron `fila-demos` todo minuto) faz uma por vez: `fila_demo_proxima`
  ('criando') → `admin_criar_demo` → nomes de site (`/api/dominio?marca=`) → gerar-logo → gerar-icone. Etapa parada >6 min vira
  'interrompida'; falha ao criar = 'erro' com "demo:<motivo>". As `admin_*` da demo aceitam a service role.
  Computador: kanban (colunas de 500 px: Todos recolhida, Sua vez, Sem WhatsApp, Ver depois, Com o robô, Fichas em preparo,
  Encerrados, Cliente, Perdido, Excluídos; regra em `naColuna`); celular: a lista por grupo. Detalhes abrem em modal.
- WhatsApp conferido (17/12/2026): o robô pergunta ao próprio WhatsApp (`onWhatsApp`, sem mandar nada) se o negócio tem
  conta: primeiro `demo_ficha->>'whatsapp'` (Instagram), depois `phone` (fixo também). Grava `prospects.whatsapp_conferido`
  (tem / nao_tem / sem_numero) e `whatsapp_numero`, para onde a 1ª mensagem vai; mudar telefone ou WhatsApp da ficha volta a nulo
  (trigger `private.reconferir_whatsapp`). Sem WhatsApp: selo, sai da lista principal para Sua vez → Sem WhatsApp, sem Gerar demo
  (`admin_criar_demo` recusa com `sem_whatsapp`) nem Liberar; só fixo sem conferência: "Conferindo WhatsApp". Código: `robo-whatsapp/src/contato.js`.
- Painel das demos aberto para ver (16/12/2026): sem login, `/<slug>/admin` de negócio `demo` no prazo abre com a visão do
  dono (`painel_visitante` / `private.visitante_da_demo`; políticas `*_demo_visitante` só para `anon`; `proxy.ts` deixa passar).
  O app recusa as gravações no próprio `createClient` (`definirSomenteLeitura`, aviso rápido no painel); sem assistente nem avisos push.
  `anon` lê `appointments` sem `token_cliente`: o painel usa `COLUNAS_AGENDAMENTO`, nunca `select('*')`. Botão **Ver o painel** no
  Como funciona. O site da demo não grava agendamento (o front simula; `book_as_guest` exige negócio ativo).
- Virar cliente (16/12/2026): na Prospecção, escolher **Cliente** num cartão com demo abre o modal (`src/app/prospeccao/virar-cliente.tsx`)
  → `admin_virar_cliente`: e-mail da dona vira `business_staff` owner (ligada a um profissional da demo, ou outra pessoa que
  atende — entra na equipe com os serviços e os horários do 1º profissional — ou só administra), `staff_limit`, domínio
  opcional (vai para `dominio_escolhido`: só vira `custom_domain` quando funcionar), `business_accounts`, negócio `active` sem prazo
  e cartão `cliente` com robô parado. No fim, mensagem pronta para a dona.
- Domínio próprio (16/12/2026): em /clientes, cliente com `dominio_escolhido` mostra os 3 passos e **Verificar** → Edge Function
  `verificar-dominio` (RDAP do Registro.br; adiciona domínio e www no projeto `agenda-barbearia` da Vercel com o segredo
  `VERCEL_TOKEN`, escopo só desse projeto; confere o DNS pelo dns.google). Tudo certo → `admin_ativar_dominio` move para
  `custom_domain`. "Ver o passo a passo" abre o modal com as entradas para a zona DNS do Registro.br.
- Histórico das configurações (17/12/2026, painel → Gerencial → Histórico, `/admin/historico`): trigger
  `private.registrar_historico` em businesses (só update), catalogo_servicos, services, barber_schedules, barbers,
  business_staff, comissoes e blocked_slots grava em `private.historico_config` só os campos de `private.historico_campos`
  que mudaram (antes/depois), agrupados pela transação (`grupo`). Não registra: sem login, mudança feita por outro trigger
  (`pg_trigger_depth() > 1`) e as páginas /prospeccao e /clientes (funções `admin_*` marcam `app.origem = 'plataforma'`;
  função `admin_*` nova que grava precisa da mesma marca). O suporte no painel do cliente é registrado ("Suporte meunegocio.vip");
  o assistente marca `app.origem = 'assistente'` em `ajuda_ia_tomar_proposta`. Leitura: `historico_config(negócio, de, até)`:
  dono tudo, profissional só `barber_id` dele, recepção não. Guarda 24 meses (pg_cron `limpar-historico-config`).
  Textos e agrupamento: `src/lib/historico.ts`; relógio nas telas: `AtalhoHistorico`. Coluna nova numa dessas tabelas
  só entra no histórico se for incluída em `historico_campos` (e o rótulo em `CAMPOS`).

## Decisões do dono (15/12/2026)
- Recepção não vê faturamento/relatórios; profissional vê o próprio faturamento e a própria comissão.
- Comissão = percentual sobre o preço cheio do serviço (sem taxa de cartão/produtos); o percentual atual vale para o período todo.
- "Fechar comanda" descartada pelo dono (15/12/2026): faturamento segue o valor da agenda.
- Ordem dos médios: regras por negócio (9) → intervalo entre atendimentos (10, sem 3º turno) → aviso de feriados (13,
  não automático) → testes de permissão e horário (14) → vários serviços num agendamento (11). Sinal via Pix depois.

Pendências pequenas:
- Apagar o agendamento de teste "Teste Presença" (id `082fe98a-ce93-4455-91e1-30d8307e4bb6`, Bruno, 14/12/2026 18:00) depois que o dono confirmar o teste da falta.
- Crítico, adiado por custo: hospedagem paga (Vercel Pro + Supabase Pro, ~US$45/mês).
- Médios/baixos: regras configuráveis, turnos e intervalos, vários serviços num agendamento, sinal via Pix, feriados, testes automatizados, link de agendamento no Google, autoexclusão LGPD.
- Antigos: robô em `MODO=real`, apagar `teste-expirado`, e-mail ao cliente via Resend (precisa da chave do dono).
