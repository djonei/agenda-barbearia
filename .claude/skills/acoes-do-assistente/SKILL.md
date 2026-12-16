---
name: acoes-do-assistente
description: Mantém o catálogo de ações do assistente da ajuda do painel do meunegocio.vip (o que a IA pode configurar pela conversa, com confirmação). Use sempre que uma mudança criar, mudar ou remover uma configuração do painel — campo, opção, limite, permissão, tela nova que grava algo no banco, coluna nova em tabela de configuração —, antes de publicar. Também quando o Djonei pedir "o assistente também deve fazer X" ou revisar o que o assistente faz.
---

# Ações do assistente

O assistente da Central de Ajuda (painel → Ajuda → **Perguntar**) explica o painel e também **faz** as
configurações pela conversa: ele propõe a mudança, o painel mostra um cartão e só grava quando a pessoa toca em
**Confirmar**. Para continuar valendo para **todas** as configurações, toda mudança de configuração no painel passa
por aqui na **mesma publicação** (junto com a skill `ajuda-do-painel`).

## Como funciona (onde fica cada parte)

1. **Catálogo** — `supabase/functions/perguntar-ajuda/acoes.ts`, lista `ACOES`. Cada ação tem:
   - `tipo` (nome único), `titulo` (onde fica no painel, aparece no cartão), `descricao` (para a IA: o que faz,
     faixas, unidades, quando usar), `perfis` (dono, profissional, recepção);
   - `parametros`: JSON Schema **estrito** (todo campo obrigatório; "não muda" = `null`; nada de `minimum`/`maxItems`);
   - `grava`: o que as telas gravam e a ação também faz (`"tabela:operação"` ou `"rpc:nome"`), para a trava;
   - `validar(p, ctx)`: confere a proposta contra os dados reais (códigos P1/S1/A1 → ids, faixas iguais às do banco,
     permissão do perfil), devolve `{ acao, linhas }` (só o que muda; `linhas` = "antes → depois" para o cartão),
     `{ erro }` (a pessoa vê o motivo) ou `null` (nada muda).
   - `FORA_DO_ASSISTENTE`: o que ele não faz, com o motivo (a IA explica onde fazer) e o que essas telas gravam.
2. **Retrato do negócio** — função `public.assistente_contexto(negócio)` (security invoker: só o que a pessoa vê).
   Configuração nova que a IA precisa conhecer (valor atual) entra aqui e em `Retrato`/`textoDoContexto` no catálogo.
3. **Executor** — `public.ajuda_ia_executar(pergunta)` (security invoker: as políticas das tabelas decidem, igual às
   telas). Um ramo `when '<tipo>' then` por ação. Regras de todo ramo:
   - conferir que cada id pertence a `v_biz` (o administrador da plataforma passa nas políticas de qualquer negócio);
   - ação só do dono: `if not v_dono then raise exception 'sem_permissao'`;
   - deixar em `n` o número de linhas alteradas (`get diagnostics n = row_count`): `n = 0` vira `sem_permissao`;
   - chamar as mesmas funções do banco que a tela chama (`add_professional`, `adicionar_acesso_painel`...) e deixar
     as regras de negócio nos gatilhos (ex.: `services_do_catalogo`), sem repetir lógica.
4. **Painel** — `src/components/admin/assistente-ajuda.tsx` mostra o cartão (não precisa mudar para ação nova).

## Quando mudou uma configuração do painel

1. **Configuração nova** (campo, opção, tela que grava): crie a ação no catálogo **ou** ponha em
   `FORA_DO_ASSISTENTE` com o motivo. Só fica de fora o que não dá para fazer bem pela conversa: escolha visual,
   envio de arquivo, o que não tem volta (excluir/remover), o que muda quem entra no painel, operação do dia a dia
   com cliente. Na dúvida, perguntar ao Djonei.
2. **Configuração que mudou** (faixa, unidade, opções, quem pode): ajuste `descricao`, `parametros`, `validar` e o
   ramo do executor para ficarem **iguais** à tela e às restrições do banco (`check`, políticas).
3. **Ação nova no banco**: nova migração com `create or replace function public.ajuda_ia_executar` **inteira**
   (todos os ramos antigos + o novo), testada com rollback antes de aplicar (ver CLAUDE.md → Banco de dados).
4. **Testes**:
   - `tests/assistente-acoes.test.ts`: acrescente um caso de `validarAcoes` para a ação (mudança válida, valor fora,
     perfil sem permissão). A trava do mesmo arquivo falha se uma gravação do painel não estiver coberta e se
     faltar ramo no executor;
   - `supabase/tests/permissoes_e_horarios.sql`: para ação nova, confirme pelo executor como quem pode (grava) e
     como quem não pode (recusa). Rodar `npm run test:banco`.
5. **Publicar a função** (ela tem dois arquivos):
   ```bash
   cd supabase/functions/perguntar-ajuda && npx -y deno check index.ts && curl -s -X POST \
     "https://api.supabase.com/v1/projects/ofmfgrwtrpuoihajenia/functions/deploy?slug=perguntar-ajuda" \
     -F 'metadata={"entrypoint_path":"index.ts","name":"perguntar-ajuda","verify_jwt":true};type=application/json' \
     -F "file=@index.ts;type=application/typescript" -F "file=@acoes.ts;type=application/typescript"
   ```
   Ordem: migração do banco → site (`main`) → função.

## Cuidados

- A IA nunca grava: só o executor, depois do **Confirmar**, com as permissões de quem confirma.
- Nunca dar à IA dado que a pessoa não pode ver: o retrato vem com as permissões dela; segredo nenhum entra.
- `token_cliente` e dados de clientes não entram no retrato.
- Limites iguais em três lugares: tela, `validar` e banco (`check`). Se um mudar, mudar os três.

## No fim

- `npm test`, `npm run test:banco`, `npx tsc --noEmit`, `npx eslint` nos arquivos alterados, `deno check`.
- Na entrega, dizer ao Djonei quais ações foram criadas ou mudadas (e o que ficou de fora, com o motivo).
