-- Imagens da demo geradas inteiras no servidor (Edge Functions gerar-logo e gerar-icone com fundo = true): o
-- andamento fica no cartão da prospecção, não na tela. Se a aba do navegador fechar no meio, o servidor termina.
-- imagens_estado: 'logo' (gerando logos) → 'icones' (gerando ícones) → nulo (pronto) ou 'erro' (imagens_erro diz o
-- motivo; com o prefixo "icone:" quando só os ícones falharam). imagens_desde: quando a etapa começou (parado há mais
-- de 6 min = interrompido). Só as funções gravam (service role); o administrador lê junto com o cartão.
alter table public.prospects
  add column if not exists imagens_estado text check (imagens_estado in ('logo', 'icones', 'erro')),
  add column if not exists imagens_erro text,
  add column if not exists imagens_desde timestamptz;
