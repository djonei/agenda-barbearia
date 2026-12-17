import type { ArtigoAjuda } from '@/lib/ajuda/tipos'

export const meuSite: ArtigoAjuda = {
  slug: 'meu-site',
  titulo: 'Meu site',
  resumo: 'Como o cliente confirma o horário, as regras para marcar e cancelar pelo site, e o tema, a logo, o ícone do app, o QR code e a capa da sua página.',
  tela: '/admin/configuracoes',
  videos: [{ arquivo: 'meu-site-85efc234', titulo: 'Regras de agendamento', cobre: ['regras'], conferido: '3d82d5d8' }],
  perfis: ['dono'],
  palavras: ['site', 'página', 'configurações', 'agendamento online', 'link de agendamento', 'regras', 'logo', 'logomarca', 'ícone', 'favicon', 'atalho', 'tela inicial', 'qrcode', 'qr', 'código qr', 'tema', 'cor de fundo', 'fundo', 'modo escuro', 'modo claro', 'fundo preto', 'fundo branco'],
  secoes: [
    {
      id: 'confirmar',
      titulo: 'Como o cliente confirma o horário',
      texto: `
- **Só nome e telefone**: o cliente escolhe o horário e informa o nome e o telefone. É o jeito mais rápido e o que menos faz o cliente desistir.
- **Com conta (Google ou e-mail e senha)**: o cliente entra com a conta Google ou cria uma senha. Com conta, ele pode ver e cancelar os próprios horários pelo site.

Marque uma ou as duas. Com as duas, o cliente escolhe na hora de confirmar. Pelo menos uma precisa ficar marcada: para desmarcar a única, marque a outra antes.`,
    },
    {
      id: 'regras',
      titulo: 'Regras de agendamento',
      texto: `
Valem para o que o cliente faz **pelo site**. Pelo painel, a equipe marca, remarca e cancela a qualquer hora.

- **Antecedência mínima**: quanto tempo antes o cliente precisa marcar, em minutos, horas ou dias (até 7 dias). Exemplo: com 2 horas, às 14h o site só oferece horários a partir das 16h. Procedimentos longos costumam pedir 1 dia. Use **0** para sem antecedência.
- **Agenda aberta até**: até quantos dias à frente o site aceita agendamento, de 1 a 365 dias. Exemplo: com 21 dias, o cliente só vê horários das próximas 3 semanas.
- **Cliente cancela ou remarca até**: o prazo para o cliente cancelar ou remarcar sozinho, em horas ou dias (até 7 dias). Depois disso, só falando com vocês. Use **0** para até a hora do horário.

Digite o número, escolha a unidade e toque em **Salvar**. Embaixo de cada campo aparece como a regra fica para o cliente.

A mudança vale para os próximos agendamentos.`,
    },
    {
      id: 'tema',
      titulo: 'Tema',
      texto: `
Escolha **Escuro** ou **Claro**. O tema muda o fundo, os textos e a fonte dos títulos do seu site. A troca é salva na hora.

- A cor de destaque do seu negócio é ajustada sozinha para continuar fácil de ler no fundo novo.
- Se a logo em imagem foi feita para o outro fundo e ficaria apagada, o site desenha um contorno fino em volta dela. A logo criada pelo próprio site já muda junto com o tema.

O painel não muda: ele segue o claro ou escuro do seu celular, ou o botão de sol e lua no topo do painel.`,
    },
    {
      id: 'logo',
      titulo: 'Logo',
      texto: `
É a logo que aparece no topo do seu site e do painel. Toque numa das logos para trocar. A troca é salva na hora.

Para usar a sua, toque em **Enviar logo** e escolha a imagem no celular ou no computador:

- Pode ser PNG, JPG ou WebP, com até 5 MB.
- Prefira PNG com fundo transparente: a logo fica bem sobre a cor do site.
- O tamanho é ajustado sozinho, não precisa recortar.

A logo enviada aparece primeiro, marcada como **Sua logo**. Ela também aparece na prévia quando você manda o link do site pelo WhatsApp.`,
    },
    {
      id: 'icone',
      titulo: 'Ícone do app',
      texto: `
É o ícone que aparece na tela do celular quando o cliente salva o seu site, e na aba do navegador.

Os ícones criados para o seu negócio aparecem aqui. Toque em um para usar. A troca é salva na hora.

Para usar o seu, toque em **Enviar ícone** e escolha a imagem:

- A imagem precisa ser quadrada, com pelo menos 512 × 512 pixels.
- Pode ser PNG, JPG ou WebP, com até 5 MB.

O ícone enviado aparece primeiro, marcado como **Seu ícone**.

> No iPhone, quem já salvou o site na tela continua com o ícone antigo: para ver o novo, é preciso apagar o atalho e salvar o site de novo. No Android, a troca pode levar alguns dias.`,
    },
    {
      id: 'qr-code',
      titulo: 'QR code do site',
      texto: `
É um código que abre o seu site quando o cliente aponta a câmera do celular para ele. Imprima e cole no balcão, no espelho ou no cartão de visita.

Toque em **Baixar QR code** para salvar a imagem no celular ou no computador. Ela vem em tamanho grande, boa para imprimir.

Embaixo do QR aparece o endereço que ele abre. Se o seu negócio tem domínio próprio, o QR abre o domínio. O endereço meunegocio.vip com o nome do seu negócio continua funcionando, então um QR já impresso não para de funcionar.`,
    },
    {
      id: 'capa',
      titulo: 'Capa do site',
      texto: `
É a foto que aparece no topo da sua página, atrás da logo. Toque numa das fotos para trocar, ou em **Sem foto**. A troca é salva na hora.

Se o seu site usa uma foto própria, ela aparece primeiro, marcada como **Sua foto**.`,
    },
    {
      id: 'outras-telas',
      titulo: 'O que fica em outras telas',
      texto: `
- **Foto e horários de cada pessoa**: em **Equipe**, tocando no lápis da pessoa.
- **Serviços e preços**: em **Serviços**.
- **Folgas, férias e feriados**: em **Ausências**.

Só o dono muda as configurações do site.`,
    },
  ],
  perguntas: [
    { pergunta: 'Como faço o cliente marcar sem criar conta?', resposta: 'Em Como o cliente confirma o horário, deixe marcado Só nome e telefone.', secao: 'confirmar' },
    { pergunta: 'Como impeço o cliente de marcar em cima da hora?', resposta: 'Em Regras de agendamento, digite a Antecedência mínima (por exemplo, 2 horas) e toque em Salvar.', secao: 'regras' },
    { pergunta: 'Como abro a agenda para mais dias à frente?', resposta: 'Em Regras de agendamento, digite em Agenda aberta até quantos dias à frente o cliente pode marcar (de 1 a 365) e toque em Salvar.', secao: 'regras' },
    { pergunta: 'Posso limitar o agendamento a 21 dias?', resposta: 'Sim. Em Regras de agendamento, digite 21 em Agenda aberta até e toque em Salvar.', secao: 'regras' },
    { pergunta: 'Qual é o prazo para o cliente cancelar sozinho pelo site?', resposta: 'Até o prazo escolhido em Cliente cancela ou remarca até. Depois, só falando com vocês.', secao: 'regras' },
    { pergunta: 'Como mudo o tema do site para fundo claro ou escuro?', resposta: 'Em Tema, toque em Claro ou em Escuro. A troca é salva na hora.', secao: 'tema' },
    { pergunta: 'Como troco a logo do meu negócio?', resposta: 'Em Logo, toque em Enviar logo e escolha a imagem. Prefira PNG com fundo transparente.', secao: 'logo' },
    { pergunta: 'Como troco o ícone que aparece no celular?', resposta: 'Em Ícone do app, toque no ícone que quiser ou em Enviar ícone.', secao: 'icone' },
    { pergunta: 'Troquei o ícone e o celular continua com o antigo. Por quê?', resposta: 'No iPhone, apague o atalho e salve o site de novo. No Android, a troca pode levar alguns dias.', secao: 'icone' },
    { pergunta: 'Onde pego o QR code do meu site?', resposta: 'Em QR code do site, toque em Baixar QR code e imprima a imagem.', secao: 'qr-code' },
    { pergunta: 'Como troco a foto do topo do site?', resposta: 'Em Capa do site, toque na foto que quiser. A troca é salva na hora.', secao: 'capa' },
    { pergunta: 'Onde mudo os horários de atendimento?', resposta: 'Em Equipe, no lápis de cada pessoa.', secao: 'outras-telas' },
  ],
}
