-- Prospecção: "não" educado (Recusa logo de cara) deixa a porta aberta. Se a pessoa voltar a escrever,
-- o robô lê a mensagem e responde quando for pergunta ou abertura, em vez de passar a conversa para o Djonei.
alter table public.prospects add column if not exists porta_aberta boolean not null default false;
comment on column public.prospects.porta_aberta is
  'Perdido por um "não" educado: se a pessoa voltar a escrever, o robô lê e responde quando for pergunta ou abertura.';
