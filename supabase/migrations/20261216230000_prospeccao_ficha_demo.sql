-- Prospecção: ficha da demonstração, coletada numa sessão com o Claude (Google Places + leitura das avaliações).
-- Guarda tudo o que o botão "Gerar demo" precisa para criar o site com a cara do negócio, menos as logos,
-- que são geradas na hora do clique. Nula = ainda sem ficha (o botão não aparece).
alter table public.prospects add column if not exists demo_ficha jsonb;

comment on column public.prospects.demo_ficha is
  'Ficha para gerar a demonstração (marca, frase, profissionais, serviços, horários, cores, capa, WhatsApp e fontes). Nula = sem ficha.';
