import type { ArtigoAjuda } from '@/lib/ajuda/tipos'

export const relatorios: ArtigoAjuda = {
  slug: 'relatorios',
  titulo: 'Relatórios',
  resumo: 'Quanto o negócio faturou, quantos atendimentos, faltas e clientes, por profissional e por serviço.',
  tela: '/admin/relatorios',
  videos: [{ arquivo: 'relatorios-3dacb43a', titulo: 'Relatórios', cobre: ['periodo', 'resumo', 'graficos', 'comissao'], conferido: 'f98e2988' }],
  perfis: ['dono', 'profissional'],
  palavras: ['relatório', 'faturamento', 'quanto ganhei', 'quanto faturei', 'receita', 'vendas', 'números', 'resultado do mês', 'comissão'],
  secoes: [
    {
      id: 'de-onde-vem',
      titulo: 'De onde vêm os números',
      texto: `
Os relatórios são feitos a partir da **agenda**. Todo horário que **já passou** conta como atendido, a não ser que tenha sido marcado como **falta** ou cancelado.

O valor de cada atendimento é o **preço do serviço na hora em que foi marcado**. Descontos e venda de produtos não entram.`,
    },
    {
      id: 'periodo',
      titulo: 'Escolher o período',
      texto: `
Toque em **Este mês**, **Mês passado**, **Últimos 7 dias** ou **Últimos 30 dias**. Para outras datas, toque em **Escolher datas** e informe o início e o fim. O período pode ter até 1 ano.

As datas escolhidas aparecem logo abaixo dos botões.`,
    },
    {
      id: 'resumo',
      titulo: 'O que cada número quer dizer',
      texto: `
- **Faturamento**: a soma dos atendimentos do período. Embaixo aparece o do período anterior, para comparar.
- **Atendimentos**: quantos horários foram atendidos.
- **Ticket médio**: quanto cada atendimento rendeu, em média.
- **Clientes atendidos**: quantas pessoas diferentes vieram, e quantas vieram pela primeira vez.
- **Faltas**: quantos clientes faltaram, o quanto isso representa dos horários, e quantos horários foram cancelados.
- **Comissões**: o total de comissão do período, para quem tem percentual definido.

Se o período ainda não acabou, aparece também quantos horários **ainda estão marcados** e quanto eles devem render.`,
    },
    {
      id: 'graficos',
      titulo: 'Por dia, por profissional e por serviço',
      texto: `
- **Faturamento por dia**: cada coluna é um dia. Toque numa coluna para ver o valor e o número de atendimentos. Se preferir, toque em **Ver em tabela**.
- **Por profissional**: quantos atendimentos e quanto cada pessoa faturou, as faltas e a comissão. Só o dono vê essa parte.
- **Por serviço**: quanto cada serviço rendeu e quantas vezes foi feito.`,
    },
    {
      id: 'comissao',
      titulo: 'Comissão',
      texto: `
A comissão é um **percentual sobre o preço do serviço**, definido pelo dono para cada pessoa em **Equipe**, na página dela.

O percentual de hoje vale para o período todo do relatório. Se o dono mudar o percentual, os relatórios de meses passados também passam a mostrar o novo valor.`,
    },
    {
      id: 'quem-ve',
      titulo: 'Quem vê o quê',
      texto: `
- O **dono** vê os números do negócio todo, com a divisão por profissional.
- Cada **profissional** vê só os próprios números, com o título **Seus números**, incluindo a própria comissão.
- A **recepção** não vê relatórios.`,
    },
  ],
  perguntas: [
    { pergunta: 'Quanto faturei este mês?', resposta: 'Abra Relatórios em Este mês. O valor aparece em Faturamento.', secao: 'resumo' },
    { pergunta: 'Como vejo o faturamento de outro período?', resposta: 'Toque em Escolher datas e informe o início e o fim. Pode ser até 1 ano.', secao: 'periodo' },
    { pergunta: 'Quanto cada profissional faturou?', resposta: 'Veja a parte Por profissional, mais abaixo na tela. Só o dono vê essa parte.', secao: 'graficos', perfis: ['dono'] },
    { pergunta: 'Qual serviço mais rende?', resposta: 'Veja a parte Por serviço, no fim da tela.', secao: 'graficos' },
    { pergunta: 'O que é ticket médio?', resposta: 'É quanto cada atendimento rendeu, em média, no período.', secao: 'resumo' },
    { pergunta: 'Por que o faturamento não bate com o que recebi?', resposta: 'O relatório usa o preço do serviço na agenda. Descontos, produtos e taxas não entram.', secao: 'de-onde-vem' },
    { pergunta: 'Como é calculada a comissão?', resposta: 'É o percentual da pessoa sobre o preço dos serviços que ela atendeu no período.', secao: 'comissao' },
    { pergunta: 'Quanto vou receber de comissão?', resposta: 'Abra Relatórios e veja Sua comissão, no período que quiser.', secao: 'quem-ve', perfis: ['profissional'] },
    { pergunta: 'Os clientes que faltaram entram no faturamento?', resposta: 'Não. Só entram os horários atendidos. As faltas aparecem separadas.', secao: 'de-onde-vem' },
  ],
}
