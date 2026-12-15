# meunegocio.vip — contexto para o Claude

SaaS multi-negócio de agendamento online (barbearias, manicures, salões, estética, sobrancelha) em Brusque/SC.
Cada negócio tem um site em `/<slug>` (ou domínio próprio) e um painel em `/<slug>/admin`.
Venda: prospecção no Google → demo com a marca do prospect → robô de WhatsApp (`robo-whatsapp/`, roda no PC do dono).

## Stack e publicação
- Next.js 16 (webpack), React 19, Tailwind v4. Domínio próprio é roteado em `src/proxy.ts`.
- Supabase, projeto `ofmfgrwtrpuoihajenia` (sa-east-1). Migrações em `supabase/migrations/`.
- A Vercel publica a `main` em produção (www.meunegocio.vip). O dono autorizou publicar na `main`:
  commit no branch de trabalho, push no branch e em `main`, depois esperar o deploy de produção terminar.
- Antes de publicar: `npx tsc --noEmit`, `npx eslint <arquivos alterados>`, `npm run build`.
  Dívida de lint antiga (ignorar): set-state-in-effect na agenda (~linha 140), ausencias, servicos, equipe, booking-flow;
  variáveis não usadas DAY_NAMES/services/schedules na agenda.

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
- `token_cliente` (link do cliente) dá poder de cancelar/remarcar: não expor a outros profissionais.

## Já entregue (dez/2026)
- Avisos push para a equipe (Edge Function `avisar-equipe`, `public/sw.js`, `src/components/admin/avisos-push.tsx`); clique abre o agendamento.
- Remarcar no painel e link do cliente `/<slug>/meu-horario/<token>` (ver, cancelar, remarcar, salvar na agenda).
- Catálogo de serviços do negócio (`catalogo_servicos`) com preço/duração próprios por profissional; cliente pode agendar por serviço com "qualquer profissional".
- Serviços do profissional dentro do cadastro dele (Equipe → profissional).
- Presença: todo agendamento é considerado atendido; o profissional marca só a falta (`appointments.presenca = 'faltou'`).
  A falta libera o horário para encaixe (card dividido como o cancelado); desfazer é recusado se o horário já foi reaproveitado.

## Próximos itens de prioridade alta (nesta ordem)
1. Lista de clientes (CRM): histórico, frequência, quem parou de vir, faltas.
2. Recepcionista que não aparece como profissional na agenda/site.
3. Relatórios e comissão (talvez com "fechar atendimento/comanda" como confirmação opcional).

Pendências pequenas:
- Apagar o agendamento de teste "Teste Presença" (id `082fe98a-ce93-4455-91e1-30d8307e4bb6`, Bruno, 14/12/2026 18:00) depois que o dono confirmar o teste da falta.
- Crítico, adiado por custo: hospedagem paga (Vercel Pro + Supabase Pro, ~US$45/mês).
- Médios/baixos: regras configuráveis, turnos e intervalos, vários serviços num agendamento, sinal via Pix, feriados, testes automatizados, link de agendamento no Google, autoexclusão LGPD.
- Antigos: robô em `MODO=real`, apagar `teste-expirado`, e-mail ao cliente via Resend (precisa da chave do dono).
