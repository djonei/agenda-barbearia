import type { ArtigoAjuda } from '@/lib/ajuda/tipos'

export const meuSite: ArtigoAjuda = {
  slug: 'meu-site',
  titulo: 'Meu site',
  resumo: 'A logo, o ícone do app e a capa da sua página, como o cliente confirma o horário e as regras para marcar e cancelar pelo site.',
  tela: '/admin/configuracoes',
  video: { id: 'H8Hd-a_tFkI', titulo: 'Regras de agendamento' },
  perfis: ['dono'],
  palavras: ['site', 'página', 'configurações', 'agendamento online', 'link de agendamento', 'regras', 'logo', 'logomarca', 'ícone', 'favicon', 'atalho', 'tela inicial'],
  secoes: [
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
      id: 'capa',
      titulo: 'Capa do site',
      texto: `
É a foto que aparece no topo da sua página, atrás da logo. Toque numa das fotos para trocar, ou em **Sem foto**. A troca é salva na hora.

Se o seu site usa uma foto própria, ela aparece primeiro, marcada como **Sua foto**.`,
    },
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

- **Antecedência mínima**: quanto tempo antes o cliente precisa marcar. Exemplo: com 2 horas, às 14h o site só oferece horários a partir das 16h. Procedimentos longos costumam pedir 1 dia. Opções: **Sem antecedência**, 30 minutos, 1, 2, 3, 6 ou 12 horas, 1, 2 ou 3 dias.
- **Agenda aberta até**: até quantos dias à frente o site aceita agendamento. Opções: **1 semana**, **2 semanas**, **30 dias**, **60 dias** ou **90 dias**.
- **Cliente cancela ou remarca até**: o prazo para o cliente cancelar ou remarcar sozinho. Depois disso, só falando com vocês. Opções: **Até a hora do horário** ou 1, 2, 3, 6, 12, 24 ou 48 horas antes.

> Só dá para escolher entre essas opções. Para um prazo diferente (por exemplo, 21 dias), escolha a opção mais próxima.

A mudança é salva assim que você escolhe a opção e vale para os próximos agendamentos.`,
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
    { pergunta: 'Como troco a logo do meu negócio?', resposta: 'Em Logo, toque em Enviar logo e escolha a imagem. Prefira PNG com fundo transparente.', secao: 'logo' },
    { pergunta: 'Como troco o ícone que aparece no celular?', resposta: 'Em Ícone do app, toque no ícone que quiser ou em Enviar ícone.', secao: 'icone' },
    { pergunta: 'Troquei o ícone e o celular continua com o antigo. Por quê?', resposta: 'No iPhone, apague o atalho e salve o site de novo. No Android, a troca pode levar alguns dias.', secao: 'icone' },
    { pergunta: 'Como troco a foto do topo do site?', resposta: 'Em Capa do site, toque na foto que quiser. A troca é salva na hora.', secao: 'capa' },
    { pergunta: 'Como faço o cliente marcar sem criar conta?', resposta: 'Em Como o cliente confirma o horário, deixe marcado Só nome e telefone.', secao: 'confirmar' },
    { pergunta: 'Como impeço o cliente de marcar em cima da hora?', resposta: 'Em Regras de agendamento, escolha a Antecedência mínima.', secao: 'regras' },
    { pergunta: 'Como abro a agenda para mais dias à frente?', resposta: 'Em Regras de agendamento, mude Agenda aberta até.', secao: 'regras' },
    { pergunta: 'Qual é o prazo para o cliente cancelar sozinho pelo site?', resposta: 'Até o prazo escolhido em Cliente cancela ou remarca até. Depois, só falando com vocês.', secao: 'regras' },
    { pergunta: 'Onde mudo os horários de atendimento?', resposta: 'Em Equipe, no lápis de cada pessoa.', secao: 'outras-telas' },
  ],
}
