-- Catálogo de serviços do negócio.
-- Antes cada profissional tinha a própria cópia de cada serviço ("Corte" cadastrado 4 vezes).
-- Agora o serviço é do negócio (nome, preço e duração) e "services" passa a ser
-- "o serviço X feito pelo profissional Y", com preço e duração próprios opcionais.
-- services continua com nome, preço, duração e ativo já calculados, então agendamento,
-- link do cliente, avisos e agenda seguem lendo services como antes.

create table public.catalogo_servicos (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null check (btrim(name) <> ''),
  description text,
  duration_minutes integer not null check (duration_minutes between 5 and 720),
  price numeric not null check (price >= 0),
  active boolean not null default true,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index catalogo_servicos_nome_unico on public.catalogo_servicos (business_id, lower(btrim(name)));
create index catalogo_servicos_business on public.catalogo_servicos (business_id);

alter table public.services
  add column catalogo_id uuid references public.catalogo_servicos(id) on delete cascade,
  add column oferece boolean not null default true,
  add column preco_proprio boolean not null default false,
  add column duracao_propria boolean not null default false;

-- Dados atuais: um item de catálogo por nome em cada negócio, com o preço e a duração mais comuns.
insert into public.catalogo_servicos (business_id, name, duration_minutes, price, active, position)
select g.business_id,
       (array_agg(s.name order by s.name))[1],
       mode() within group (order by s.duration_minutes),
       mode() within group (order by s.price),
       bool_or(s.active),
       row_number() over (partition by g.business_id order by min(s.price), lower(btrim(min(s.name))))
from public.services s
join public.barbers g on g.id = s.barber_id
group by g.business_id, lower(btrim(s.name));

update public.services s
set catalogo_id = c.id,
    name = c.name,
    oferece = s.active,
    preco_proprio = s.price <> c.price,
    duracao_propria = s.duration_minutes <> c.duration_minutes,
    active = s.active and c.active
from public.barbers b, public.catalogo_servicos c
where b.id = s.barber_id
  and c.business_id = b.business_id
  and lower(btrim(c.name)) = lower(btrim(s.name));

alter table public.services alter column catalogo_id set not null;
create unique index services_catalogo_profissional on public.services (catalogo_id, barber_id);

-- Mantém services coerente com o catálogo (nome, preço, duração e ativo calculados)
create or replace function private.services_do_catalogo()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_biz uuid;
  c public.catalogo_servicos%rowtype;
  v_dono boolean;
begin
  select business_id into v_biz from public.barbers where id = new.barber_id;
  v_dono := current_user not in ('authenticated', 'anon') or private.is_owner_of(v_biz);

  if tg_op = 'UPDATE' and not v_dono and new.catalogo_id <> old.catalogo_id then
    raise exception 'sem_permissao' using errcode = '42501';
  end if;

  if new.catalogo_id is null then
    -- Inserção pelo nome (cadastro de negócio, novo profissional copiando outro): usa ou cria o item do catálogo
    select * into c from public.catalogo_servicos
    where business_id = v_biz and lower(btrim(name)) = lower(btrim(new.name));
    if not found then
      if not v_dono then
        raise exception 'so_dono_cria_servico' using errcode = '42501';
      end if;
      insert into public.catalogo_servicos (business_id, name, duration_minutes, price,
        position)
      values (v_biz, btrim(new.name), new.duration_minutes, new.price,
        coalesce((select max(position) + 1 from public.catalogo_servicos where business_id = v_biz), 1))
      returning * into c;
    else
      new.preco_proprio := new.price is distinct from c.price;
      new.duracao_propria := new.duration_minutes is distinct from c.duration_minutes;
    end if;
    new.catalogo_id := c.id;
    if tg_op = 'INSERT' then new.oferece := coalesce(new.active, true); end if;
  else
    select * into c from public.catalogo_servicos where id = new.catalogo_id;
  end if;

  if c.business_id is distinct from v_biz then
    raise exception 'servico_de_outro_negocio' using errcode = '22023';
  end if;

  new.name := c.name;
  if not new.preco_proprio or new.price is null then new.price := c.price; new.preco_proprio := false; end if;
  if not new.duracao_propria or new.duration_minutes is null then
    new.duration_minutes := c.duration_minutes; new.duracao_propria := false;
  end if;
  new.active := new.oferece and c.active;
  return new;
end;
$$;

create trigger services_do_catalogo
before insert or update on public.services
for each row execute function private.services_do_catalogo();

-- Mudou o catálogo: atualiza o serviço de cada profissional (o gatilho acima recalcula os valores)
create or replace function private.catalogo_propagar()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.services set catalogo_id = catalogo_id where catalogo_id = new.id;
  return null;
end;
$$;

create trigger catalogo_propagar
after update of name, duration_minutes, price, active on public.catalogo_servicos
for each row execute function private.catalogo_propagar();

-- Acesso: o site lê os serviços ativos; a equipe lê todos do negócio; só o dono altera o catálogo
alter table public.catalogo_servicos enable row level security;

create policy catalogo_leitura on public.catalogo_servicos for select to anon, authenticated
  using (active or (select private.is_staff_of(business_id)));
create policy catalogo_dono on public.catalogo_servicos for all to authenticated
  using ((select private.is_owner_of(business_id)))
  with check ((select private.is_owner_of(business_id)));

grant select on public.catalogo_servicos to anon, authenticated;
grant insert, update, delete on public.catalogo_servicos to authenticated;

-- Novo profissional copiando os serviços de outro: mantém o mesmo item do catálogo e o preço próprio
create or replace function public.add_professional(p_business uuid, p_name text, p_email text default null, p_copy_from uuid default null)
returns uuid language plpgsql security definer set search_path to '' as $function$
declare
  v_slug text;
  v_base text;
  v_n int := 1;
  v_staff uuid;
  v_barber uuid;
begin
  if not private.is_owner_of(p_business) then
    raise exception 'Somente o dono pode adicionar profissionais' using errcode = '42501';
  end if;
  if coalesce(trim(p_name), '') = '' then
    raise exception 'Informe o nome' using errcode = '22023';
  end if;

  v_base := trim(both '-' from regexp_replace(translate(lower(trim(p_name)), 'áàâãäéèêëíìîïóòôõöúùûüçñ', 'aaaaaeeeeiiiiooooouuuucn'), '[^a-z0-9]+', '-', 'g'));
  if v_base = '' then v_base := 'profissional'; end if;
  v_slug := v_base;
  while exists (select 1 from public.barbers where business_id = p_business and slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;

  if coalesce(trim(p_email), '') <> '' then
    insert into public.business_staff (business_id, email, role)
    values (p_business, lower(trim(p_email)), 'staff')
    on conflict (business_id, email) do update set email = excluded.email
    returning id into v_staff;
  end if;

  insert into public.barbers (business_id, name, slug, staff_id)
  values (p_business, trim(p_name), v_slug, v_staff)
  returning id into v_barber;

  if p_copy_from is not null then
    insert into public.services (barber_id, catalogo_id, name, duration_minutes, price, oferece, preco_proprio, duracao_propria)
    select v_barber, s.catalogo_id, s.name, s.duration_minutes, s.price, s.oferece, s.preco_proprio, s.duracao_propria
    from public.services s
    join public.barbers b on b.id = s.barber_id
    where s.barber_id = p_copy_from and b.business_id = p_business;
  end if;

  return v_barber;
end;
$function$;
