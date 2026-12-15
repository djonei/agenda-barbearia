-- Recepção e outros acessos ao painel que não atendem: pessoa da equipe (business_staff) sem profissional
-- ligado (barbers). Não aparece na agenda nem no site e não conta no limite de profissionais do plano.
-- O acesso é sempre à agenda da equipe: 'gerenciar_equipe' (marca, remarca, cancela) ou 'ver_equipe' (só consulta).

alter table public.business_staff
  add column if not exists nome text check (char_length(nome) <= 60);

grant insert (nome), update (nome) on public.business_staff to authenticated;

create or replace function public.adicionar_acesso_painel(p_business uuid, p_nome text, p_email text, p_acesso text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_id uuid;
begin
  if not private.is_owner_of(p_business) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  if coalesce(btrim(p_nome), '') = '' then
    raise exception 'Informe o nome' using errcode = '22023';
  end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'E-mail inválido' using errcode = '22023';
  end if;
  if p_acesso not in ('ver_equipe', 'gerenciar_equipe') then
    raise exception 'Acesso inválido' using errcode = '22023';
  end if;
  insert into public.business_staff (business_id, email, role, agenda_access, nome)
  values (p_business, v_email, 'staff', p_acesso, left(btrim(p_nome), 60))
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on function public.adicionar_acesso_painel(uuid, text, text, text) from public, anon;
grant execute on function public.adicionar_acesso_painel(uuid, text, text, text) to authenticated;

-- Remove só acessos sem profissional ligado (profissional sai por remove_professional) e nunca o dono.
create or replace function public.remover_acesso_painel(p_staff uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_business uuid;
begin
  select business_id into v_business from public.business_staff
  where id = p_staff and role = 'staff'
    and not exists (select 1 from public.barbers b where b.staff_id = p_staff);
  if v_business is null or not private.is_owner_of(v_business) then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;
  delete from public.push_inscricoes
  where business_id = v_business and email = (select email from public.business_staff where id = p_staff);
  delete from public.business_staff where id = p_staff;
end;
$$;

revoke all on function public.remover_acesso_painel(uuid) from public, anon;
grant execute on function public.remover_acesso_painel(uuid) to authenticated;
