---
name: video-de-ajuda
description: Cria ou refaz os vídeos curtos da Central de Ajuda do painel do meunegocio.vip (vertical 9:16, narração da Thalita, capturas do painel com toques marcados), posta no YouTube como não listado e liga o vídeo ao artigo. Use em /video-de-ajuda, "faz o vídeo da tela X", "refaz o vídeo da Agenda", "a tela mudou, atualiza o vídeo" ou quando um artigo da ajuda ganhar um passo a passo que pede vídeo.
---

# Vídeo de ajuda

Cada artigo da Central de Ajuda (`src/conteudo/ajuda/<tela>.ts`) pode ter um vídeo curto que mostra **uma** tarefa
da tela, passo a passo. O artigo mostra o botão **Ver o vídeo** no topo e "Vídeo: <título>" no fim (campo `video:`).

**O que fazer** está em /clientes, nas listas "Vídeos da Ajuda para gravar" (`src/conteudo/ajuda/videos-a-gravar.ts`)
e "para regravar" (artigos com `video.refazer`). Quem decide se um vídeo entra nessas listas é a skill
`ajuda-do-painel` (seção "Vídeos"); esta skill grava, posta e tira o vídeo da lista.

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
  mesmo os de demonstração. O YouTube já removeu um vídeo ("A ficha do cliente") por mostrar telefone.
- **Onde fica:** YouTube, canal "Meu Negócio VIP" (@meunegociovip), como **não listado**. O título no YouTube é o
  mesmo `titulo` do roteiro e do campo `video:` do artigo.
- **Postar é publicar:** mostrar o vídeo ao Djonei e postar só depois do "ok" dele.

## Onde fica cada coisa

- Scripts (neste repositório): `.claude/skills/video-de-ajuda/scripts/`
  - `roteiros.py`: um roteiro por tela (`ROTEIROS`), com as falas, legendas e quadros.
  - `video.py`: monta o vídeo (quadros + legendas + narração).
- Capturas e vídeos prontos (fora do repositório, por tamanho e por terem dados de demonstração):
  `C:\Users\DSch05\Videos\meunegocio-ajuda\`
  - `capturas/<nome>/*.jpg`: as capturas de cada vídeo;
  - `ajuda-<nome>.mp4`: o vídeo montado.
  - Outra pasta: variável de ambiente `VIDEOS_AJUDA`.
- Precisa de Python com `edge_tts` e `Pillow`, e do `ffmpeg`/`ffprobe` no PATH (já instalados neste PC).

## Passo 1 — Roteiro

1. Ler o artigo da tela e escolher a tarefa (normalmente a seção principal do passo a passo).
2. Dividir em 3 a 5 passos. Para cada um: `fala` (narração), `legenda` (texto curto na tela) e os `quadros`.
3. Mostrar ao Djonei as falas e legendas antes de capturar.

## Passo 2 — Capturas

1. Usar o navegador integrado (`mcp__Claude_Browser__*`) com o painel da `barbearia-modelo` (a vitrine, com dados de
   demonstração), no tamanho de celular (`resize_window` preset `mobile`).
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

## Passo 4 — Postar e ligar ao artigo

1. Mandar o vídeo ao Djonei (`SendUserFile`) e esperar o "ok".
2. Postar no YouTube Studio pelo Chrome do Djonei (canal @meunegociovip): título = `titulo` do roteiro,
   visibilidade **Não listado**.
3. Pegar o id do vídeo (o trecho depois de `youtu.be/` ou `v=`) e gravar no artigo, em `src/conteudo/ajuda/<tela>.ts`:
   `video: { id, titulo, cobre, conferido }`
   - `cobre`: os ids das seções do artigo que o vídeo mostra;
   - `conferido`: a impressão do texto dessas seções (`impressaoDoVideo` em `src/lib/ajuda/videos.ts`; o
     `tests/ajuda-videos.test.ts` mostra o valor esperado quando falha);
   - vídeo regravado: tirar o `refazer`. Vídeo da lista "para gravar": tirar a linha de `videos-a-gravar.ts`.
4. `npm test`, `npx tsc --noEmit` e publicar como de costume (CLAUDE.md).

## Vídeos existentes (15/12/2026)

| Nome | Título | Artigo |
|---|---|---|
| agenda | Marcar um horário pelo painel | agenda.ts |
| ausencias | Registrar uma ausência | ausencias.ts |
| clientes | A ficha do cliente | clientes.ts |
| servicos | Cadastrar um serviço | servicos.ts |
| equipe | Horários de atendimento | equipe.ts |
| relatorios | Relatórios | relatorios.ts |
| meu-site | Regras de agendamento | meu-site.ts |

Regravar (vídeo com `refazer`): o vídeo antigo segue no ar até o novo subir (decisão do Djonei, 17/12/2026).
Refazer só as capturas que mudaram, montar de novo, postar o novo, trocar o `id` no artigo e apagar o antigo no
YouTube com o "ok" do Djonei.
