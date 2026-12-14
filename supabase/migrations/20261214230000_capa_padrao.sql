-- Negócio novo nasce com uma das 3 capas prontas da sua categoria (public/capas), escolhida ao acaso.
create or replace function private.capa_padrao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.background_url is null and new.category in ('barbearia', 'manicure', 'salao', 'estetica', 'sobrancelha') then
    new.background_url := '/capas/' || new.category || '-' || (1 + floor(random() * 3))::int || '.webp';
  end if;
  return new;
end;
$$;

drop trigger if exists capa_padrao on public.businesses;
create trigger capa_padrao
  before insert on public.businesses
  for each row execute function private.capa_padrao();
