-- Robô de prospecção: marca a resposta que usou algo fora das regras (docs/prospeccao-whatsapp.md), para a revisão.
alter table public.prospect_messages add column if not exists fora_das_regras text;
comment on column public.prospect_messages.fora_das_regras is
  'Preenchido pelo robô quando a resposta usou algo que não está nas regras: o quê e por quê. Nulo = seguiu as regras.';
