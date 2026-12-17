import type { ArtigoAjuda } from '@/lib/ajuda/tipos'

export const agenda: ArtigoAjuda = {
  slug: 'agenda',
  titulo: 'Agenda',
  resumo: 'Veja os horários do dia ou da semana, marque clientes, remarque, cancele e registre faltas.',
  tela: '/admin/agenda',
  videos: [
    { arquivo: 'agenda-4aff7334', titulo: 'Marcar um horário pelo painel', cobre: ['marcar'], conferido: '110f04be' },
    { arquivo: 'avisos-0e197248', titulo: 'Avisos no celular', cobre: ['avisos'], conferido: 'fbf33feb' },
  ],
  palavras: ['agenda', 'calendário', 'horários do dia', 'compromissos'],
  secoes: [
    {
      id: 'como-ler',
      titulo: 'Como ler a agenda',
      texto: `
Escolha **Dia** para ver cada horário em detalhe ou **Semana** para ter a visão dos 7 dias. Use as setas para avançar ou voltar e toque em **Hoje** para retornar ao dia atual.

Quando há mais de uma pessoa na equipe, aparecem botões com o nome de cada uma. Toque num nome para ver só a agenda dela, ou em **Todos** para ver a equipe inteira lado a lado.

O que cada horário mostra na visão Dia:
- **Disponível**: horário livre.
- **Nome do cliente e serviço**: horário marcado. Se o atendimento passa de um horário (serviço longo ou vários serviços juntos), na visão **Dia** ele aparece num card só, mais alto, com o horário de início e o de fim (ex.: 09:30 e 10:30) e os serviços abaixo do nome do cliente. Na visão **Semana**, os horários seguintes aparecem num tom mais claro.
- **Ausente**: período bloqueado por folga, férias ou outro motivo.
- **Horário dividido com um X vermelho**: o cliente cancelou ou faltou. O lado **Disponível** permite encaixar outra pessoa.
- **Destaque amarelo**: o horário que está acontecendo agora.

Na visão Semana, cada profissional tem uma cor, e a legenda fica logo acima dos dias.

> A agenda se atualiza sozinha: quando um cliente marca, cancela ou remarca pelo site, o horário aparece na hora, sem precisar recarregar.`,
    },
    {
      id: 'marcar',
      titulo: 'Marcar um horário pelo painel',
      texto: `
Para marcar um cliente que pediu horário por telefone, WhatsApp ou pessoalmente:

1. Na visão **Dia**, toque num horário **Disponível** do profissional.
2. Escreva o **nome do cliente**. A partir de 3 letras (ou 3 números do telefone), aparecem os clientes que já foram atendidos: toque em um para preencher o nome e o telefone. Cliente novo: escreva o nome e, se tiver, o telefone.
3. Escolha o **serviço**. Se o cliente vai fazer mais de um, toque nos outros em **Fazer junto** (até 4). O total de tempo e de valor aparece logo abaixo.
4. Confira o **horário** e toque em **Salvar**.

Se outra pessoa ocupou esse horário antes, aparece um aviso para escolher outro.

Se o atendimento sai do horário de trabalho do profissional (passa do fim do expediente, pega o almoço ou uma ausência), aparece um alerta. Para marcar assim mesmo, como numa hora extra, marque **Agendar mesmo assim** e toque em **Salvar**. Pelo site, o cliente nunca consegue marcar fora do horário.

> Sempre que puder, coloque o telefone. É por ele que o cliente aparece na tela **Clientes**, com histórico e botão de WhatsApp.

Na mesma janela há o botão **Marcar ausência neste horário**, um atalho para bloquear aquele horário.`,
    },
    {
      id: 'detalhes',
      titulo: 'Ver os detalhes de um agendamento',
      texto: `
Toque em qualquer horário marcado para ver o nome e o telefone do cliente, o profissional, os serviços, a data, o horário e o preço.

Os detalhes também mostram se o horário foi **agendado pela equipe** ou **agendado pelo site**, e, nos cancelados, quem cancelou.`,
    },
    {
      id: 'remarcar',
      titulo: 'Remarcar',
      texto: `
1. Toque no agendamento e depois em **Remarcar**.
2. Escolha o **dia**. Se outro profissional faz o mesmo serviço, você também pode trocar o profissional.
3. Toque num dos horários livres e em **Confirmar**.

Horários com **borda tracejada** caem dentro de uma ausência marcada. A equipe pode encaixar o cliente mesmo assim, se quiser.

> Quando o agendamento tem mais de um serviço, ele continua com o mesmo profissional.`,
    },
    {
      id: 'cancelar',
      titulo: 'Cancelar',
      texto: `
1. Toque no agendamento.
2. Toque em **Cancelar agendamento** e depois em **Confirmar cancelamento**.

O horário fica livre na hora e aparece dividido na agenda, com o lado **Disponível** para encaixar outro cliente.

> O cancelamento não pode ser desfeito. Se cancelou por engano, basta marcar o cliente de novo no mesmo horário.`,
    },
    {
      id: 'falta',
      titulo: 'Quando o cliente falta',
      texto: `
Todo horário que já passou conta automaticamente como **atendido**. Você só precisa avisar quando o cliente **não veio**:

1. Depois que o horário começou, toque no agendamento.
2. Toque em **Marcar falta**.

A falta libera o horário para encaixe e fica registrada no histórico do cliente. Quem falta 2 vezes ou mais aparece no filtro **Faltosos** da tela Clientes.

Marcou por engano? Toque em **Desfazer**. Só não dá para desfazer se outro cliente já foi encaixado naquele horário.`,
    },
    {
      id: 'feriados',
      titulo: 'Aviso de feriado',
      texto: `
Até 3 semanas antes de um feriado nacional, aparece um aviso no topo da agenda quando alguém da equipe trabalha nesse dia. O aviso aparece para quem gerencia a agenda da equipe, e nada é fechado sem você decidir:

- **Fechar o dia**: marca ausência de dia inteiro, com o nome do feriado, para quem atende nesse dia. O site deixa de oferecer horários.
- **Vamos abrir**: o dia segue normal e o aviso some deste aparelho.

Se já houver clientes marcados no feriado, o aviso mostra quantos são e oferece **Ver o dia**. Fechar o dia **não cancela** esses horários: é preciso remarcá-los.

> Feriados estaduais e municipais não entram no aviso. Para eles, registre uma ausência na tela **Ausências**.`,
    },
    {
      id: 'avisos',
      titulo: 'Avisos no celular',
      texto: `
Toque em **Ativar avisos**, no topo da agenda, para receber uma notificação neste aparelho sempre que um cliente agendar, cancelar ou remarcar. Ao tocar na notificação, a agenda abre direto no horário.

- **No iPhone**: primeiro toque em **Compartilhar** e em **Adicionar à Tela de Início**. Depois abra o painel pelo ícone, entre e ative os avisos.
- **Se aparecer que os avisos estão bloqueados**: libere as notificações nas configurações do site, no navegador, e recarregue a página.

Os avisos valem para o aparelho em que foram ativados. Para receber em outro celular, ative nele também. Para parar, toque em **Desligar**.

Com os avisos ligados, toque em **Configurar** para escolher o que recebe. A escolha é sua (cada pessoa da equipe tem a própria) e vale para todos os seus aparelhos:

- **De quem**: **Só os meus agendamentos** ou **Toda a equipe**. Aparece para o dono e para quem vê ou gerencia a agenda da equipe. Quem cuida só da própria agenda recebe só os próprios avisos. Na recepção, as opções são **Toda a equipe** ou **Nenhum (não receber da equipe)**.
- **Quais avisos**: **Novo agendamento**, **Cancelamento** e **Remarcação**. Desmarque o que não quer receber e toque em **Salvar**.

Sem mudar nada, o dono e quem gerencia a agenda da equipe recebem os avisos de todos; os demais, só os próprios. Todos recebem os três tipos.

> Sem nenhum tipo marcado, você não recebe avisos, mas o aparelho continua ligado: é só marcar de novo.`,
    },
    {
      id: 'quem-ve',
      titulo: 'Quem vê e quem altera a agenda',
      texto: `
O dono do negócio define o acesso de cada pessoa da equipe em **Equipe**, no cadastro do profissional, em **Acesso à agenda**:

- **Só a própria agenda**: vê e altera apenas os próprios horários.
- **Vê a agenda da equipe**: consulta os horários dos colegas, sem o telefone dos clientes e sem poder alterar.
- **Gerencia a agenda da equipe**: marca, remarca, cancela e lança ausências para qualquer pessoa. Ideal para recepção.

O dono sempre gerencia a agenda de todos.`,
    },
  ],
  perguntas: [
    { pergunta: 'Como marco um horário para um cliente?', resposta: 'Na visão Dia, toque num horário Disponível, preencha o nome, escolha o serviço e toque em Salvar. Serve para quem pediu horário por telefone, WhatsApp ou pessoalmente.', secao: 'marcar' },
    { pergunta: 'Como marco dois serviços no mesmo horário, como corte e barba?', resposta: 'Ao marcar, escolha o serviço principal e toque nos outros em "Fazer junto". O tempo e o valor somam sozinhos.', secao: 'marcar' },
    { pergunta: 'Como mudo o dia ou o horário de um cliente?', resposta: 'Toque no agendamento, depois em Remarcar. Escolha o dia e um horário livre e toque em Confirmar.', secao: 'remarcar' },
    { pergunta: 'Como cancelo o horário de um cliente?', resposta: 'Toque no agendamento, em Cancelar agendamento e em Confirmar cancelamento. O horário fica livre na hora.', secao: 'cancelar' },
    { pergunta: 'Cancelei por engano. Dá para desfazer?', resposta: 'Não. Marque o cliente de novo no mesmo horário; ele continua livre, a não ser que alguém tenha ocupado.', secao: 'cancelar' },
    { pergunta: 'O cliente não veio. O que faço?', resposta: 'Depois que o horário começou, toque no agendamento e em Marcar falta. O horário fica livre para encaixe.', secao: 'falta' },
    { pergunta: 'Preciso marcar que o cliente foi atendido?', resposta: 'Não. Todo horário que já passou conta como atendido. Só marque quando o cliente faltar.', secao: 'falta' },
    { pergunta: 'Por que não consigo desfazer uma falta?', resposta: 'Porque outro cliente já foi encaixado naquele horário depois da falta.', secao: 'falta' },
    { pergunta: 'O que significa o horário dividido com um X vermelho?', resposta: 'O cliente cancelou ou faltou. O lado Disponível permite encaixar outra pessoa nesse horário.', secao: 'como-ler' },
    { pergunta: 'Como vejo a agenda de um profissional só?', resposta: 'Toque no nome dele nos botões acima da agenda. Para ver a equipe toda, toque em Todos.', secao: 'como-ler' },
    { pergunta: 'Como fecho a barbearia num feriado?', resposta: 'Quando o aviso de feriado aparecer na agenda, toque em Fechar o dia. Para feriados da cidade, registre uma ausência.', secao: 'feriados' },
    { pergunta: 'Fechei o dia do feriado. Os clientes marcados foram cancelados?', resposta: 'Não. Fechar o dia só impede novas marcações. Os horários já marcados precisam ser remarcados.', secao: 'feriados' },
    { pergunta: 'Como recebo aviso no celular quando um cliente marca?', resposta: 'Toque em Ativar avisos no topo da agenda. No iPhone, adicione o painel à Tela de Início antes.', secao: 'avisos' },
    { pergunta: 'Como paro de receber aviso dos agendamentos dos colegas?', resposta: 'Toque em Configurar, no quadro de avisos da agenda, escolha Só os meus agendamentos e toque em Salvar.', secao: 'avisos' },
    { pergunta: 'Dá para receber só os cancelamentos?', resposta: 'Sim. Em Configurar, no quadro de avisos da agenda, deixe marcado só Cancelamento e toque em Salvar.', secao: 'avisos' },
    { pergunta: 'Por que não vejo o telefone dos clientes dos meus colegas?', resposta: 'Seu acesso é para consultar a agenda da equipe. Nesse caso o telefone fica escondido. Quem define é o dono, em Equipe.', secao: 'quem-ve' },
    { pergunta: 'Por que não consigo marcar horário para outro profissional?', resposta: 'Seu acesso permite alterar só a própria agenda. O dono pode mudar isso em Equipe, no seu cadastro.', secao: 'quem-ve' },
  ],
}
