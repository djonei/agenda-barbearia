-- Logo do negócio enviada pelo dono em Meu site.
-- Pasta pública "logos" (o site e a prévia do link leem a imagem pelo endereço público).
-- Caminho dos arquivos: <business_id>/<arquivo>.png. Só o dono do negócio (ou o suporte) envia, troca e apaga.
-- O app reduz a imagem e grava sempre em PNG (mantém o fundo transparente e funciona na prévia do link).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 2097152, array['image/png'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function private.dono_da_pasta(p_nome text)
returns boolean language sql stable security definer set search_path = '' as $$
  select case
    when (storage.foldername(p_nome))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then private.is_owner_of(((storage.foldername(p_nome))[1])::uuid)
    else false
  end;
$$;
grant execute on function private.dono_da_pasta(text) to authenticated;

drop policy if exists logos_dono_insert on storage.objects;
drop policy if exists logos_dono_update on storage.objects;
drop policy if exists logos_dono_delete on storage.objects;
create policy logos_dono_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'logos' and (select private.dono_da_pasta(name)));
create policy logos_dono_update on storage.objects for update to authenticated
  using (bucket_id = 'logos' and (select private.dono_da_pasta(name)));
create policy logos_dono_delete on storage.objects for delete to authenticated
  using (bucket_id = 'logos' and (select private.dono_da_pasta(name)));
