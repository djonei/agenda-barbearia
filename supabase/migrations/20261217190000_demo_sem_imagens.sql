-- Trava: demo sem logo ou sem ícone não vai para o robô. Liberar para o robô (robo_pausado true → false) antes da
-- 1ª mensagem é recusado com 'demo_sem_imagens' se o negócio da demo não tiver opções de logo e ícone gravados.
-- Conversa já aberta (Devolver ao robô) não é afetada. O robô também confere antes da 1ª mensagem.
create or replace function private.demo_tem_imagens(p_slug text) returns boolean
language sql stable set search_path = '' as $$
  select exists (
    select 1 from public.businesses b
    where b.slug = p_slug and coalesce(cardinality(b.logo_options), 0) > 0 and b.icone_url is not null
  )
$$;

create or replace function private.travar_demo_sem_imagens() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.robo_pausado and not new.robo_pausado and new.whatsapp_jid is null and new.demo_slug is not null
     and not private.demo_tem_imagens(new.demo_slug) then
    raise exception 'demo_sem_imagens' using hint = 'Gere a logo e os ícones em Ver imagens antes de liberar para o robô.';
  end if;
  return new;
end;
$$;

drop trigger if exists travar_demo_sem_imagens on public.prospects;
create trigger travar_demo_sem_imagens before update of robo_pausado on public.prospects
  for each row execute function private.travar_demo_sem_imagens();
