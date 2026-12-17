---
name: video-de-ajuda
description: Cria, refaz ou retira os vídeos curtos da Central de Ajuda do painel do meunegocio.vip (vertical 9:16, narração da Thalita, capturas do painel com toques marcados), publica no Backblaze B2 (bucket meunegocio-ajuda) e liga o vídeo ao artigo. Use em /video-de-ajuda, "faz o vídeo da tela X", "refaz o vídeo da Agenda", "a tela mudou, atualiza o vídeo" ou quando um artigo da ajuda ganhar um passo a passo que pede vídeo.
---

# Vídeo de ajuda

Cada artigo da Central de Ajuda (`src/conteudo/ajuda/<tela>.ts`) pode ter um vídeo curto que mostra **uma** tarefa
da tela, passo a passo. O artigo mostra o botão **Ver o vídeo** no topo e "Vídeo: <título>" no fim (campo `videos`, um item por vídeo; uma tela pode ter vários).

**Quem decide** o que gravar, refazer ou retirar é a skill `ajuda-do-painel` (seção "Vídeos"), na mesma publicação
da mudança no painel; esta skill só produz, publica e liga ao artigo. O que ficou pendente está em /clientes, nas
listas "Vídeos da Ajuda para gravar" (`src/conteudo/ajuda/videos-a-gravar.ts`) e "para regravar" (artigos com
`refazer` em `videos`).

## Regras fixas (decididas pelo Djonei em 15/12/2026)

- **Formato:** vertical 9:16 (1080×1920), pensado para o celular. Uma tarefa por vídeo.
- **Voz:** Thalita neural (`pt-BR-ThalitaMultilingualNeural`), gerada pelo edge-tts (sem conta). As vozes do Windows
  (Maria, Daniel) foram recusadas por soarem robóticas. Se o edge-tts parar de funcionar, falar com o Djonei sobre o
  Azure Speech.
- **Palavras difíceis:** antes de montar, ouvir as marcas, siglas e palavras estrangeiras (ex.: "WhatsApp"). Se a voz
  embolar, **trocar a frase**; nunca escrever a palavra "do jeito que se fala".
- **Texto:** a fala e a legenda saem do artigo da tela, sem inventar. Nomes de botões e opções exatamente como na tela.
  A legenda é a versão curta da fala (até ~4 linhas na tela).
- **Dados pessoais:** borrar antes de postar o e-mail do dono na lista da Equipe e **qualquer telefone** de cliente,
  mesmo os de demonstração. O YouTube já removeu um vídeo ("A ficha do cliente") por mostrar telefone; vale também no Backblaze.
- **Onde fica (desde 17/12/2026):** Backblaze B2 da conta do Djonei, bucket público `meunegocio-ajuda`
  (`https://f005.backblazeb2.com/file/meunegocio-ajuda/`). A página do artigo toca o vídeo no player do navegador
  (`urlDoVideo` / `urlDaCapa` em `src/lib/ajuda/videos.ts`). Os vídeos antigos seguem no YouTube (@meunegociovip,
  não listados), fora do site; apagar lá só quando o Djonei pedir.
- **Chave:** `C:\Users\DSch05\backblaze-meunegocio.txt` (`keyID` / `applicationKey`), chave
  `meunegocio-ajuda-videos`, só deste bucket, leitura e escrita. Usar só pelo `publicar.py`; nunca exibir, copiar
  ou commitar.
- **Nada direto no banco (decisão do Djonei, 17/12/2026):** agendamento, ausência ou outra coisa criada para o vídeo
  fica na `barbearia-modelo` (um a mais na vitrine não atrapalha); não apagar depois. Criar, cancelar ou desfazer
  qualquer coisa é sempre pelo painel (o front), nunca por SQL: comando no banco abre janela de aprovação para o
  Djonei e trava o processo. Consultar o banco para conferir também não é preciso; conferir pela tela.
- **Sem pedir "ok" (decisão do Djonei, 17/12/2026):** roteiro, gravação, publicação e ligação ao artigo seguem
  direto, sem esperar aprovação. O Djonei assiste depois de publicado e pede ajustes se precisar. Na entrega,
  mandar o vídeo (`SendUserFile`) com as falas usadas.

## Onde fica cada coisa

- Scripts (neste repositório): `.claude/skills/video-de-ajuda/scripts/`
  - `roteiros.py`: um roteiro por tela (`ROTEIROS`), com as falas, legendas e quadros.
  - `video.py`: monta o vídeo (quadros + legendas + narração).
  - `publicar.py`: envia o vídeo e a capa ao bucket (`python publicar.py <nome>`), apaga (`apagar <arquivo>`) e
    lista (`listar`).
- Capturas e vídeos prontos (fora do repositório, por tamanho e por terem dados de demonstração):
  `C:\Users\DSch05\Videos\meunegocio-ajuda\`
  - `capturas/<nome>/*.jpg`: as capturas de cada vídeo;
  - `ajuda-<nome>.mp4`: o vídeo montado.
  - Outra pasta: variável de ambiente `VIDEOS_AJUDA`.
- Precisa de Python com `edge_tts` e `Pillow`, e do `ffmpeg`/`ffprobe` no PATH (já instalados neste PC).

## Passo 1 — Roteiro

1. Ler o artigo da tela e escolher a tarefa (normalmente a seção principal do passo a passo).
2. Dividir em 3 a 5 passos. Para cada um: `fala` (narração), `legenda` (texto curto na tela) e os `quadros`.
3. Seguir direto para as capturas (as falas vão na entrega, junto com o vídeo).

## Passo 2 — Capturas

1. Usar o navegador integrado (`mcp__Claude_Browser__*`) com o painel da `barbearia-modelo` (a vitrine, com dados de
   demonstração), no tamanho de celular (`resize_window` preset `mobile`), logado com a **conta de vídeos**
   `djoneis+videos@gmail.com` (dona só da vitrine, criada em 17/12/2026, ligada ao profissional
   Thiago: aparece como "Thiago" e vê as telas de um dono que atende, como "Só os meus agendamentos" nos avisos). O login fica guardado no navegador integrado; nunca usar a conta pessoal do Djonei, que é
   administradora da plataforma. Sem login (painel de demonstração) não aparecem os avisos e nada é salvo.
   Login caiu: pedir ao Djonei para entrar de novo nessa conta no navegador integrado (eu não digito senha).
2. As capturas saem com 585 px de largura (DPR 1,5); o vídeo usa **585×1040**. Cortar/ajustar para esse tamanho.
3. Uma captura por momento da tarefa, nomeadas com a letra da tela e o número (`a1.jpg`, `a2.jpg`…), em
   `capturas/<nome>/`. A última costuma mostrar o resultado (vira o `final`).
4. Anotar onde o dedo toca em cada passo: coordenadas `(x, y)` no quadro 585×1040. O vídeo desenha um círculo dourado ali.
5. Borrar os dados pessoais (ver regras) já na captura.
6. Voltar o navegador ao tamanho normal (`resize_window` preset `desktop`).

## Passo 3 — Montar

1. Escrever o roteiro em `ROTEIROS` (formato no topo de `video.py`):
   - `quadros`: `[(captura, (x, y) ou None, segundos ou None)]`; `None` nos segundos = o resto do tempo da fala.
   - `abertura`: a captura atrás do título; `final`: a captura do resultado, ou `None`.
2. Rodar, de dentro da pasta `scripts`:
   ```bash
   python roteiros.py <nome>
   ```
   Sai `ajuda-<nome>.mp4` na pasta dos vídeos, com a duração.
3. Assistir/ouvir: conferir pronúncia, tempo de cada quadro e se o círculo cai no lugar certo. Ajustar e montar de novo.

## Passo 4 — Publicar e ligar ao artigo

1. Assistir/conferir o vídeo montado (Passo 3) e seguir: não esperar o "ok" do Djonei.
2. De dentro da pasta `scripts`:
   ```bash
   python publicar.py <nome>
   ```
   Envia `ajuda-<nome>.mp4` e a capa (o quadro de 1,5 s, com o título) e imprime o `arquivo` (`<nome>-<impressão>`).
   Vídeo novo sempre ganha nome novo, então o celular de quem já viu não fica com o antigo.
3. Gravar no artigo, em `src/conteudo/ajuda/<tela>.ts`, um item em `videos`: `{ arquivo, titulo, cobre, conferido }`
   - `cobre`: os ids das seções do artigo que o vídeo mostra;
   - `conferido`: a impressão do texto dessas seções (`impressaoDoVideo` em `src/lib/ajuda/videos.ts`; o
     `tests/ajuda-videos.test.ts` mostra o valor esperado quando falha);
   - vídeo regravado: tirar o `refazer`. Vídeo da lista "para gravar": tirar a linha de `videos-a-gravar.ts`.
4. Conferir no servidor local que o vídeo toca no artigo (seção "Vídeo" no fim).
5. `npm test`, `npx tsc --noEmit` e publicar como de costume (CLAUDE.md).
   Na entrega, mandar o vídeo ao Djonei (`SendUserFile`) para ele validar depois; ajuste pedido = refazer.
6. Depois da publicação no ar, apagar o arquivo antigo do bucket: `python publicar.py apagar <arquivo antigo>`.

## Retirar um vídeo

Funcionalidade removida e a tarefa do vídeo não existe mais: tirar o item de `videos` no artigo, publicar o site e depois
`python publicar.py apagar <arquivo>`.

## Vídeos existentes (17/12/2026, no Backblaze)

| Nome | Título | Artigo | Arquivo |
|---|---|---|---|
| agenda | Marcar um horário pelo painel | agenda.ts | agenda-4aff7334 |
| avisos | Avisos no celular | agenda.ts | avisos-0e197248 |
| ausencias | Registrar uma ausência | ausencias.ts | ausencias-7f528bf5 |
| clientes | A ficha do cliente | clientes.ts | clientes-a18e2a1a |
| servicos | Cadastrar um serviço | servicos.ts | servicos-2b4d532e |
| equipe | Horários de atendimento | equipe.ts | equipe-ef6760a1 |
| relatorios | Relatórios | relatorios.ts | relatorios-3dacb43a |
| meu-site | Regras de agendamento | meu-site.ts | meu-site-85efc234 |

O valor certo é sempre o do artigo (`arquivo` em `videos`); esta tabela é só para localizar.

Regravar (vídeo com `refazer`): o vídeo antigo segue no ar até o novo subir (decisão do Djonei, 17/12/2026).
Refazer só as capturas que mudaram, montar de novo, publicar o novo, trocar o `arquivo` no artigo e, com a
publicação no ar, apagar o antigo do bucket (`python publicar.py apagar <arquivo antigo>`).
