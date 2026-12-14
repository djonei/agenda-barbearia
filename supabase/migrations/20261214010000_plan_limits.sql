-- Limite de profissionais ativos por plano (1, 2, 5 ou 10). Nulo = sem limite (demonstrações).
alter table public.businesses add column if not exists staff_limit int
  check (staff_limit is null or staff_limit between 1 and 100);

-- Impede passar do limite ao criar ou reativar um profissional.
create or replace function private.enforce_staff_limit()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare v_limit int; v_active int;
begin
  if new.active and (tg_op = 'INSERT' or not old.active) then
    select staff_limit into v_limit from public.businesses where id = new.business_id;
    if v_limit is not null then
      select count(*) into v_active from public.barbers
       where business_id = new.business_id and active and id <> new.id;
      if v_active >= v_limit then
        raise exception 'O plano atual permite até % profissionais ativos', v_limit using errcode = 'PL001';
      end if;
    end if;
  end if;
  return new;
end;
$$;
create trigger barbers_staff_limit before insert or update of active on public.barbers
  for each row execute function private.enforce_staff_limit();

-- Campos de contrato só mudam pelo meunegocio.vip, nunca pelo painel do cliente.
create or replace function private.protect_business_columns()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user in ('authenticated', 'anon') and (
       new.status is distinct from old.status
    or new.demo_expires_at is distinct from old.demo_expires_at
    or new.staff_limit is distinct from old.staff_limit
    or new.slug is distinct from old.slug
    or new.custom_domain is distinct from old.custom_domain) then
    raise exception 'Este campo é gerenciado pelo meunegocio.vip' using errcode = '42501';
  end if;
  return new;
end;
$$;
create trigger businesses_protect_columns before update on public.businesses
  for each row execute function private.protect_business_columns();
