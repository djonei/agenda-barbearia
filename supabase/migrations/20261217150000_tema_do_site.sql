-- Meu site → Tema: o dono troca o tema do site (claro/escuro). A coluna theme já era gravável pelo dono.
-- tema_das_cores guarda para qual tema as cores do negócio foram escolhidas: o painel preenche com o tema anterior
-- na primeira troca, e o site ajusta a cor de destaque para continuar legível no outro fundo. Nulo = o tema atual.
alter table public.businesses add column if not exists tema_das_cores text
  check (tema_das_cores in ('dark', 'light'));
comment on column public.businesses.tema_das_cores is
  'Tema para o qual as cores (destaque) foram escolhidas; preenchido na primeira troca de tema em Meu site. Nulo = o tema atual.';

grant update (tema_das_cores) on public.businesses to authenticated;
