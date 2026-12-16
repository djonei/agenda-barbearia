-- Robô de prospecção: quem respondeu não é o responsável e passou o contato de quem é.
alter table public.prospects
  add column if not exists contato_nome text,
  add column if not exists indicacao_pendente boolean not null default false;

comment on column public.prospects.contato_nome is 'Nome do responsável pelo negócio, quando alguém indicou (o telefone dele vai para phone).';
comment on column public.prospects.indicacao_pendente is 'O robô ainda precisa mandar a primeira mensagem ao responsável indicado.';
