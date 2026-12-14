-- Robô de prospecção pelo WhatsApp (roda no computador do administrador, com a chave de serviço).

alter table public.prospects
  add column if not exists is_test boolean not null default false,
  add column if not exists robo_pausado boolean not null default false,
  add column if not exists whatsapp_jid text,
  add column if not exists followups smallint not null default 0;

comment on column public.prospects.is_test is 'Contato de teste: o robô em modo teste só fala com estes; em modo real, nunca.';
comment on column public.prospects.robo_pausado is 'O Djonei assumiu a conversa: o robô registra as mensagens, mas não responde.';
comment on column public.prospects.whatsapp_jid is 'Identificador do contato no WhatsApp (número ou LID), para reconhecer respostas.';
comment on column public.prospects.followups is 'Quantos acompanhamentos sem resposta já foram enviados.';

create table if not exists public.prospect_messages (
  id uuid primary key default gen_random_uuid(),
  prospect_id uuid not null references public.prospects(id) on delete cascade,
  direction text not null check (direction in ('in', 'out')),
  author text not null check (author in ('cliente', 'robo', 'djonei')),
  body text not null,
  wa_id text unique,
  created_at timestamptz not null default now()
);
create index if not exists prospect_messages_prospect_idx on public.prospect_messages (prospect_id, created_at);

alter table public.prospect_messages enable row level security;
grant select on public.prospect_messages to authenticated;
drop policy if exists prospect_messages_admin_select on public.prospect_messages;
create policy prospect_messages_admin_select on public.prospect_messages for select to authenticated
  using ((select private.is_platform_admin()));
