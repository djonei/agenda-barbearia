-- Lista de prospecção (CRM simples). Privada: RLS ligado e nenhuma política,
-- então só é acessível por SQL administrativo, nunca pelo site.
create table public.prospects (
  id uuid primary key default gen_random_uuid(),
  google_place_id text not null unique,
  name text not null,
  category text not null,
  google_type text,
  rating numeric(2,1),
  reviews int,
  website text,
  website_kind text not null check (website_kind in ('sem_site', 'so_rede_social', 'site_proprio', 'concorrente')),
  phone text,
  address text,
  maps_url text,
  status text not null default 'novo'
    check (status in ('novo', 'demo_criada', 'contatado', 'respondeu', 'negociando', 'fechado', 'descartado')),
  demo_slug text references public.businesses(slug) on update cascade on delete set null,
  notes text,
  contacted_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.prospects enable row level security;
revoke all on public.prospects from anon, authenticated;
