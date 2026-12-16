-- Fila de fichas: o botão "Pedir ficha" da Prospecção grava a data do pedido;
-- a skill revisar-prospect (sessão do Claude no PC do dono) atende a fila e limpa o pedido.
alter table public.prospects add column if not exists ficha_pedida_em timestamptz;

comment on column public.prospects.ficha_pedida_em is
  'Pedido de ficha feito na Prospecção, à espera da skill revisar-prospect. Nulo depois de atendido.';
