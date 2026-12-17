---
name: ajuda-do-painel
description: Cria e atualiza os artigos da Central de Ajuda do painel do meunegocio.vip (src/conteudo/ajuda/). Use sempre que uma mudança no projeto alterar algo que quem usa o painel percebe — tela nova, botão, texto, regra, permissão, quem vê o quê, ou configuração do painel que muda o site do cliente —, antes de publicar. Também quando o Djonei pedir "atualiza a ajuda", "cria o artigo da tela X" ou revisar artigos.
---

# Ajuda do painel

A Central de Ajuda fica em `/<negócio>/admin/ajuda` e explica o painel para o dono, o profissional e a recepção.
Ela precisa sempre descrever o sistema **como ele está**. Mudou algo que o usuário do painel percebe → a ajuda muda
junto, na **mesma publicação**.

## Quando usar

Use quando a mudança altera o que alguém do painel vê ou faz:
- tela nova ou tela que mudou (seção, botão, campo, filtro, aviso, mensagem de erro);
- regra nova ou alterada (prazo, limite, cálculo, o que acontece ao tocar em algo);
- permissão: quem vê ou altera o quê (dono, profissional, recepção);
- configuração do painel que muda o site do cliente (ex.: regras de agendamento, logo, capa).

Não precisa quando a mudança é só interna: correção que não muda o comportamento combinado, teste, refatoração,
dado de demonstração, rotina do banco, ajuste de desempenho. Na dúvida, abrir o artigo da tela e conferir se algum
trecho ficou errado.

## Onde fica cada coisa

- Artigos: `src/conteudo/ajuda/<tela>.ts`, um por tela, listados em `src/conteudo/ajuda/index.ts` (`ARTIGOS`, na ordem do menu).
- Tipos e formato: `src/lib/ajuda/tipos.ts`. Texto das seções em Markdown reduzido (`src/components/admin/texto-ajuda.tsx`):
  parágrafos, listas com `- ` ou `1. `, `**negrito**` e `> ` para dica. Nada além disso.
- Busca: `src/lib/ajuda/busca.ts` (`EXPRESSOES`, `SINONIMOS`). Testes da busca: `tests/ajuda-busca.test.ts`.
- Trava: `tests/ajuda-cobertura.test.ts` falha se uma tela do painel ficar sem artigo ou sem o "?".
- Botão "?" ao lado do título da tela: `<AtalhoAjuda tela="/admin/<tela>" />` (`src/components/admin/atalho-ajuda.tsx`);
  `tela` é o caminho depois do slug do negócio e precisa ser igual ao `tela` do artigo.

## Estrutura do artigo

- `slug`, `titulo` (nome da tela no menu), `resumo` (1 ou 2 frases do que dá para fazer na tela), `tela`.
- `perfis`: quem vê o artigo. Sem o campo, todos. Seções e perguntas também têm `perfis` quando a parte vale só para
  alguns (ex.: só o dono altera preço → seção com `perfis: ['dono']`). Conferir a regra no código e no banco
  (`is_owner_of`, `pode_gerenciar_agenda`, `semRelatorios` etc.) antes de escrever quem pode o quê.
- `secoes`: uma por assunto da tela, na ordem em que aparecem na tela. `id` curto, sem acento, vira âncora (`#id`).
- `perguntas`: 4 a 8 perguntas frequentes escritas como o usuário perguntaria; cada uma aponta para a `secao` que responde.
  A resposta tem uma ou duas frases e diz onde tocar.
- `palavras`: termos que o usuário pode digitar e que não aparecem no texto.
- `video`: `{ id, titulo }` do vídeo no YouTube (não listado, vertical 9:16), só quando existir. `titulo` é o tema do
  vídeo (o mesmo título do YouTube); aparece no fim do artigo como "Vídeo: <titulo>", com o botão **Ver o vídeo** no topo.
  Criar ou refazer o vídeo: skill `video-de-ajuda`.

## Como escrever

- Tom amigável, frases curtas, sem termos técnicos (nada de "banco", "cadastro de registro", "status", "slot").
  Fala com "você"; o cliente final é "o cliente"; a equipe é "vocês" ou "a equipe".
- Resumido, mas sem deixar de fora o que é preciso para usar a função: o que é, como fazer, o que acontece depois,
  quem pode e os limites (prazo, tamanho, quantidade).
- Nomes de botões, seções e opções **em negrito e exatamente como estão na tela**.
- Exemplo concreto quando a regra tem número (ex.: "com 2 horas, às 14h o site só oferece horários a partir das 16h").
- **Nunca inventar.** Escrever só o que o código faz de verdade: ler a tela e a regra no banco antes. Se não der para
  confirmar um comportamento, perguntar ao Djonei em vez de supor.
- Coisa que fica em outra tela: dizer onde ("em **Equipe**, tocando no lápis da pessoa").

## Busca

Depois de mexer no artigo:
1. Pensar em 2 ou 3 frases que o usuário digitaria para chegar na parte nova (do jeito dele: "trocar a logomarca",
   "cliente não veio", "quanto faturei").
2. Acrescentar em `tests/ajuda-busca.test.ts` com `primeiro('<frase>', '<artigo>', '<secao>')`.
3. Se não achar: primeiro melhorar a pergunta frequente ou as `palavras`; depois um grupo em `SINONIMOS`
   ou uma regra em `EXPRESSOES`. Cuidado com palavras que têm outro sentido (ex.: "marca" também é do verbo marcar).
4. Rodar `npm test` e conferir que as frases antigas continuam indo para o lugar certo.

## Vídeos

Cada vídeo declara as seções que mostra (`video.cobre`) e a impressão do texto delas quando foi conferido
(`video.conferido`, calculada por `impressaoDoVideo` em `src/lib/ajuda/videos.ts`). `tests/ajuda-videos.test.ts`
falha quando o texto de uma seção coberta muda, e a mensagem traz a impressão nova. Decidir **antes de publicar**:
- **A tela do vídeo mudou de um jeito que aparece na gravação** (botão, campo, passo, resultado novo ou diferente):
  `refazer: '<o que mudou, em uma frase>'` e `conferido: '<impressão nova>'`. O vídeo continua no ar (decisão do
  dono, 17/12/2026) e entra na lista "Vídeos da Ajuda para regravar" em /clientes.
- **Não aparece na gravação** (texto reescrito, regra que o vídeo não mostra): só `conferido`, com o motivo no commit.
- Mudança que aparece no vídeo mas cai numa seção fora de `cobre` não dispara a trava: ao mexer numa tela que tem
  vídeo, conferir também pelo título do vídeo e, se for o caso, marcar `refazer` à mão (ou ampliar `cobre`).
- Vídeo novo subido: trocar `id`, tirar `refazer`, conferir `cobre` e atualizar `conferido`.
- **Funcionalidade nova** (seção nova, ou recurso novo dentro de uma seção existente, como os avisos configuráveis):
  decidir se merece vídeo. Sim → incluir em `src/conteudo/ajuda/videos-a-gravar.ts` (aparece em /clientes como
  "Vídeos da Ajuda para gravar"). Seção nova faz `tests/ajuda-videos.test.ts` falhar até entrar em `SECOES_CONHECIDAS`;
  recurso novo dentro de seção existente não dispara teste: a decisão é sua, na entrega.
- Vídeo da lista "para gravar" subido: pôr `video` no artigo (com `cobre` e `conferido`) e tirar da lista.
- Na entrega, listar ao Djonei os vídeos afetados e a decisão de cada um.

## Tela nova no painel

1. Criar o artigo em `src/conteudo/ajuda/` e incluir em `ARTIGOS` na posição do menu.
2. Pôr `<AtalhoAjuda tela="/admin/<tela>" />` ao lado do `<h1>` da tela (telas de detalhe usam a `tela` do artigo da lista, ex.: `/admin/equipe`).
3. Tela que só redireciona ou que é a própria ajuda: incluir em `SEM_AJUDA` em `tests/ajuda-cobertura.test.ts`, com o motivo.

## No fim

- `npm test` (busca e trava), `npx tsc --noEmit`, `npx eslint` nos arquivos alterados.
- Na entrega, listar para o Djonei os artigos e seções criados ou alterados, para ele revisar o texto, e os vídeos
  afetados com a decisão (refazer ou não).
