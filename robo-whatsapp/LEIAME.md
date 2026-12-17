# Robô de prospecção pelo WhatsApp

Roda no computador do Djonei, conectado ao WhatsApp como um aparelho a mais (como o WhatsApp Web).

- Só fala com negócios do painel de prospecção. Conversas pessoais são ignoradas.
- Escreve as respostas com o Claude do plano pessoal (Claude Code em modo automático), seguindo `docs/prospeccao-whatsapp.md`.
- Primeiras mensagens: até `LIMITE_DIA` por dia, em horário comercial, com 12 a 30 minutos entre elas. Acompanhamentos 3 e 7 dias depois; sem resposta, marca "Perdido".
- Quem conversou e sumiu recebe até 2 retomadas (2 dias depois da última resposta do robô e mais 5 dias depois); sem resposta, o robô avisa o Djonei e para, sem marcar "Perdido".
- Quando as regras mandam, passa a conversa para o Djonei: avisa na conversa "você mesmo" do WhatsApp e para de responder aquele contato.
- Quem respondeu não é o responsável e passou o WhatsApp de quem é: o robô troca o telefone do negócio, guarda o nome (`contato_nome`), te avisa e manda a primeira mensagem ao responsável no próximo horário comercial.
- Cliente mandou áudio: o robô não responde, pausa a conversa e avisa o Djonei para ouvir e responder.
- Cliente pediu um nome de site pela demo ("Quero este nome"): o robô não responde, pausa a conversa, anota o nome no cartão e avisa o Djonei.
- Se o Djonei escrever pelo celular numa conversa de prospecção, o robô para de responder ela.
- Comandos na conversa "você mesmo": `pausar <nome>` e `retomar <nome>` (ou pelos botões da janela de conversas).

## Modos (arquivo `.env`)

- `MODO=teste`: só prospects marcados como teste (`is_test`), a qualquer hora.
- `MODO=real`: só prospects reais, respostas das 8h às 21h e primeiras mensagens em horário comercial.

## Instalação (Windows)

1. `1-instalar.cmd`: instala e pede a chave secreta do Supabase.
2. `2-entrar-no-claude.cmd`: login do Claude só para o robô (conta pessoal).
3. `3-iniciar-robo.cmd`: liga o robô e abre a janela de conversas (Chrome em modo aplicativo). Na primeira vez, a janela mostra o QR code para conectar o WhatsApp.
4. `4-criar-atalho.cmd`: cria o atalho "Robo de prospeccao" na área de trabalho. Ele liga o robô escondido, com um ícone
   perto do relógio (`bandeja.ps1`): clique duplo abre as conversas; botão direito tem "Ver registro", "Religar robô" e
   "Desligar robô". O registro fica em `robo.log`. O `3-iniciar-robo.cmd` continua servindo para ver tudo no terminal.

## Janela de conversas

Endereço local `http://127.0.0.1:3210`, só deste computador. Mostra apenas as conversas de prospecção, atualiza na hora,
permite escrever (a mensagem sai do WhatsApp do Djonei e o robô deixa a conversa com ele) e devolver a conversa ao robô.
Clicar no atalho com o robô já ligado só reabre a janela.

## Conferência dos números

Conectado, o robô confere sozinho, sem mandar mensagem, se cada negócio da prospecção tem WhatsApp: primeiro o número
da ficha (Instagram), depois o telefone do Google, fixo também. Um a cada poucos segundos, de minuto em minuto, mesmo com
o robô desligado na janela. A 1ª mensagem só vai para número conferido.

Para atualizar: `git pull` na pasta do projeto e iniciar de novo.
