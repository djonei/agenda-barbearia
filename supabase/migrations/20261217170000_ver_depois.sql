-- Prospecção: "Ver depois" em Sua vez. Negócio pronto para demo que o Djonei acha que não vale gerar agora
-- sai da fila principal e fica em Sua vez → Ver depois, até ele tirar (Voltar para Sua vez) ou gerar a demo.
alter table public.prospects add column if not exists ver_depois_em timestamptz;

comment on column public.prospects.ver_depois_em is
  'Quando foi marcado "Ver depois" (Sua vez → Ver depois); nulo = na fila principal. Só vale enquanto está pronto para demo.';
