-- Prospecção: "Excluir" esconde o negócio sem apagar (histórico e conversas do robô ficam guardados).
-- Preenchida = excluído: some da lista e dos números, aparece só no filtro Excluídos; "Restaurar" volta a nulo.
-- O robô de WhatsApp ignora os excluídos.
alter table public.prospects add column if not exists excluido_em timestamptz;

comment on column public.prospects.excluido_em is
  'Quando o negócio foi tirado da prospecção (botão Excluir). Nulo = na lista. O robô ignora os excluídos.';
