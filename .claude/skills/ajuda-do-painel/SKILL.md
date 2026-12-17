---
name: ajuda-do-painel
description: Porta de entrada única para manter a Central de Ajuda do painel do meunegocio.vip em dia — artigos (src/conteudo/ajuda/) e vídeos. Use sempre que uma funcionalidade do painel for adicionada, alterada ou removida — tela, botão, texto, regra, permissão, quem vê o quê, ou configuração do painel que muda o site do cliente —, antes de publicar: atualiza o artigo e decide, na mesma publicação, se algum vídeo precisa ser criado, refeito ou retirado. Também quando o Djonei pedir "atualiza a ajuda", "cria o artigo da tela X" ou revisar artigos.
---

# Ajuda do painel

A Central de Ajuda fica em `/<negócio>/admin/ajuda` e explica o painel para o dono, o profissional e a recepção.
Ela precisa sempre descrever o sistema **como ele está**. Mudou algo que o usuário do painel percebe → a ajuda muda
junto, na **mesma publicação**, com os artigos **e os vídeos**. Esta skill é a porta de entrada: ela decide o que muda;
a skill `video-de-ajuda` só produz e publica os vídeos.

## Roteiro de cada mudança

Para cada funcionalidade que a publicação **adiciona, altera ou remove**:

1. **Artigo** — atualizar o texto (seções abaixo). Adicionada: seção ou artigo novo. Alterada: reescrever o trecho.
   Removida: tirar a seção, as perguntas que apontam para ela, as `palavras` e as frases de busca que ficaram sem sentido.
2. **Vídeos** — decidir para cada vídeo afetado (seção "Vídeos"): criar, refazer, retirar ou só reconferir.
3. **Produzir** os vídeos decididos **na mesma publicação**, com a skill `video-de-ajuda` (eu gravo e publico no
   Backblaze; não depende do Djonei) e já ligar ao artigo, sem pedir "ok": o Djonei valida depois de publicado e
   pede ajustes se precisar. As listas de /clientes ("para gravar" ou "para regravar") ficam só para o vídeo que
   não deu para gravar agora (ex.: login da conta de vídeos caiu).
4. **Assistente** — se a mudança cria, altera ou remove uma configuração, seguir também a skill `acoes-do-assistente`.
5. **Conferir e entregar** (seção "No fim").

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
- `videos`: lista de `{ arquivo, titulo, cobre, conferido }`, um por tarefa da tela, só quando existir. Aparecem no fim
  do artigo, cada um para quem vê ao menos uma das seções de `cobre`. `arquivo` é o nome no Backblaze, impresso pelo
  `publicar.py` da skill `video-de-ajuda` (ex.: `agenda-262fff03`). `titulo` é o tema do vídeo; aparece no fim do
  artigo como "Vídeo: <titulo>", com o botão **Ver o vídeo** no topo. Criar ou refazer o vídeo: skill `video-de-ajuda`.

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

Cada vídeo (item de `videos`) declara as seções que mostra (`cobre`) e a impressão do texto delas quando foi conferido
(`conferido`, calculada por `impressaoDoVideo` em `src/lib/ajuda/videos.ts`). `tests/ajuda-videos.test.ts`
falha quando o texto de uma seção coberta muda (a mensagem traz a impressão nova) e quando aparece seção nova sem a
decisão do vídeo (`SECOES_CONHECIDAS`). Decidir **antes de publicar**, para cada caso:

- **Funcionalidade alterada, e a mudança aparece na gravação** (botão, campo, passo, resultado novo ou diferente):
  refazer o vídeo agora (skill `video-de-ajuda`), trocar `arquivo`, atualizar `conferido` e apagar o arquivo antigo do
  bucket. Não deu para gravar agora: `refazer: '<o que mudou, em uma frase>'` e `conferido: '<impressão nova>'`; o
  vídeo antigo continua no ar e entra em "Vídeos da Ajuda para regravar" em /clientes.
- **Alterada, mas não aparece na gravação** (texto reescrito, regra que o vídeo não mostra): só `conferido`, com o
  motivo no commit.
- Mudança que aparece no vídeo mas cai numa seção fora de `cobre` não dispara a trava: ao mexer numa tela que tem
  vídeo, conferir também pelo título do vídeo e, se for o caso, refazer (ou ampliar `cobre`).
- **Funcionalidade adicionada** (seção nova, ou recurso novo dentro de uma seção existente, como os avisos
  configuráveis): decidir se merece vídeo. Sim → gravar agora (skill `video-de-ajuda`) e incluir em `videos` no artigo (mesmo que a tela já tenha outro vídeo); não
  deu para gravar agora, incluir em `src/conteudo/ajuda/videos-a-gravar.ts` ("para gravar" em /clientes). Seção nova também
  entra em `SECOES_CONHECIDAS`. Recurso novo dentro de seção existente não dispara teste: a decisão é sua, na entrega.
- **Funcionalidade removida:** se o vídeo mostra o que saiu, ele está errado. A tarefa do vídeo ainda existe → refazer
  sem a parte removida. Não existe mais → tirar o vídeo de `videos` no artigo e apagar o arquivo do bucket
  (`python publicar.py apagar <arquivo>`). Tirar a seção de `SECOES_CONHECIDAS` e de `cobre`, e a linha de
  `videos-a-gravar.ts` que apontar para ela.
- Na entrega, listar ao Djonei os vídeos afetados e a decisão de cada um.

## Tela nova no painel

1. Criar o artigo em `src/conteudo/ajuda/` e incluir em `ARTIGOS` na posição do menu.
2. Pôr `<AtalhoAjuda tela="/admin/<tela>" />` ao lado do `<h1>` da tela (telas de detalhe usam a `tela` do artigo da lista, ex.: `/admin/equipe`).
3. Tela que só redireciona ou que é a própria ajuda: incluir em `SEM_AJUDA` em `tests/ajuda-cobertura.test.ts`, com o motivo.

## No fim

- `npm test` (busca e trava), `npx tsc --noEmit`, `npx eslint` nos arquivos alterados.
- Na entrega, listar para o Djonei os artigos e seções criados, alterados ou retirados, para ele revisar o texto, e
  os vídeos afetados com a decisão (criado, refeito, retirado, só reconferido ou deixado na lista de /clientes).
