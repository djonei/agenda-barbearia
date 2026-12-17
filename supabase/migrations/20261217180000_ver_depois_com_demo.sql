-- Ver depois vale para todo cartão de Sua vez (também com a demo criada). A marca sai sozinha quando o cartão anda:
-- mudou a fase, o robô foi liberado ou tirado, ou começou a conversa no WhatsApp. Assim uma resposta do negócio
-- nunca fica escondida em Ver depois.
create or replace function private.limpar_ver_depois() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.ver_depois_em is not null
     and new.ver_depois_em is not distinct from old.ver_depois_em
     and (new.status is distinct from old.status
          or new.robo_pausado is distinct from old.robo_pausado
          or new.whatsapp_jid is distinct from old.whatsapp_jid) then
    new.ver_depois_em := null;
  end if;
  return new;
end;
$$;

drop trigger if exists limpar_ver_depois on public.prospects;
create trigger limpar_ver_depois before update of status, robo_pausado, whatsapp_jid on public.prospects
  for each row execute function private.limpar_ver_depois();
