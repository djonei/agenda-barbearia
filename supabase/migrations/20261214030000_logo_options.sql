-- Opções de logo criadas para o negócio (a escolhida fica em logo_url).
alter table public.businesses add column if not exists logo_options text[];
comment on column public.businesses.logo_options is 'Logos criadas para o negócio, para escolha; a usada no site fica em logo_url.';
