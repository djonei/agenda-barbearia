-- Identidade visual gerada para quem não tem logo e domínios sugeridos para a página explicativa.
alter table public.businesses
  add column if not exists brand_core text,             -- parte principal do nome na logo (ex.: "Baltazar Lacerda")
  add column if not exists brand_descriptor text,       -- complemento (ex.: "Barbearia")
  add column if not exists logo_variant smallint not null default 1 check (logo_variant in (1, 2)),
  add column if not exists domain_suggestions text[],   -- domínios .com.br livres na última consulta
  add column if not exists domains_checked_at timestamptz;
