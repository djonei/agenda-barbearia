-- Robô de prospecção: marca a resposta automática do WhatsApp Business do negócio (saudação/ausência).
-- Ela não conta como resposta: o robô não responde e os acompanhamentos seguem.
alter table public.prospect_messages add column if not exists automatica boolean not null default false;
comment on column public.prospect_messages.automatica is
  'Mensagem recebida que o robô identificou como resposta automática do WhatsApp do negócio (não é uma pessoa).';
