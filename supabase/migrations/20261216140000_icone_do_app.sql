-- Ícone do app (tela inicial do celular, aba do navegador) criado pela plataforma para o negócio.
-- Sem ele, /<negocio>/app-icon desenha a inicial na cor do negócio.
alter table public.businesses add column if not exists icone_url text;
comment on column public.businesses.icone_url is
  'Ícone do app (PNG quadrado 512x512) criado pela plataforma: /icones/<arquivo>.png ou endereço público do armazenamento. Nulo = inicial na cor do negócio.';
