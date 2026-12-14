-- /quem-faz é página da plataforma: não pode virar endereço de negócio
alter table public.businesses drop constraint if exists businesses_slug_reserved;
alter table public.businesses add constraint businesses_slug_reserved
  check (slug not in ('prospeccao', 'auth', 'api', 'admin', 'logos', 'login', 'quem-faz'));
