import type { ArtigoAjuda } from '@/lib/ajuda/tipos'

export const ausencias: ArtigoAjuda = {
  slug: 'ausencias',
  titulo: 'Ausências',
  resumo: 'Registre folgas, férias, consultas e feriados. Nesses períodos o site não oferece horários aos clientes.',
  tela: '/admin/ausencias',
  videos: [{ arquivo: 'ausencias-7f528bf5', titulo: 'Registrar uma ausência', cobre: ['registrar'], conferido: 'efa69583' }],
  palavras: ['ausência', 'folga', 'férias', 'bloquear horário', 'dia de folga', 'fechar'],
  secoes: [
    {
      id: 'o-que-e',
      titulo: 'Para que serve',
      texto: `
Uma ausência bloqueia um período da agenda: folga, férias, consulta médica, curso ou feriado. Enquanto ela durar, o site **não oferece horários** desse profissional aos clientes, e a agenda mostra o período como **Ausente**.

Pode ser um dia inteiro, vários dias seguidos ou só algumas horas, como o horário de almoço ou uma consulta.`,
    },
    {
      id: 'registrar',
      titulo: 'Registrar uma ausência',
      texto: `
1. Toque em **Nova**.
2. Escolha o profissional. Quem gerencia a equipe também pode escolher **Todos**.
3. Escolha a **data inicial**. Para um período, como férias, escolha também a **data final**.
4. Marque **Dia inteiro** ou informe o horário de **início** e de **fim**.
5. Se quiser, escreva o **motivo**, por exemplo folga, férias ou consulta.
6. Toque em **Salvar**.

> Atalho: na **Agenda**, toque num horário Disponível e em **Marcar ausência neste horário**. A data e o horário já vêm preenchidos.`,
    },
    {
      id: 'marcados',
      titulo: 'Clientes que já estavam marcados',
      texto: `
A ausência impede novas marcações, mas **não cancela** os horários que já estavam marcados no período. Confira a agenda desses dias e remarque ou cancele os clientes, se for preciso.`,
    },
    {
      id: 'consultar',
      titulo: 'Consultar e filtrar',
      texto: `
A lista começa nas **Próximas** ausências. Você também pode ver as **Passadas (12 meses)** ou **Escolher período** com as datas que quiser.

- Quem gerencia a equipe pode tocar no nome de um profissional para ver só as ausências dele. Ao lado do nome aparece quantos dias de ausência ele tem no período.
- Para achar um tipo de ausência, procure pelo motivo, por exemplo férias ou médico.
- Acima da lista aparece o resumo: quantos registros, quantos dias e quantas pessoas.

Dias seguidos com o mesmo horário e motivo aparecem juntos num só card, como "10/01 a 20/01". Uma ausência igual para a equipe inteira aparece como **Todos**.`,
    },
    {
      id: 'apagar',
      titulo: 'Apagar uma ausência',
      texto: `
Toque na lixeira do card e confirme. Os horários voltam a aparecer no site na hora.

Ausências que já passaram ficam só como registro e não podem ser apagadas.`,
    },
    {
      id: 'quem-pode',
      titulo: 'Quem pode registrar',
      texto: `
Quem gerencia a agenda da equipe, como o dono e a recepção com esse acesso, vê e registra ausências de todos. Os demais veem e registram só as próprias.`,
    },
  ],
  perguntas: [
    { pergunta: 'Como marco uma folga?', resposta: 'Toque em Nova, escolha o profissional e a data, marque Dia inteiro e toque em Salvar.', secao: 'registrar' },
    { pergunta: 'Como marco férias de vários dias?', resposta: 'Em Nova, escolha a data inicial e a data final, marque Dia inteiro e salve.', secao: 'registrar' },
    { pergunta: 'Como bloqueio só algumas horas, como o almoço ou uma consulta?', resposta: 'Em Nova, deixe Dia inteiro desmarcado e informe o horário de início e de fim.', secao: 'registrar' },
    { pergunta: 'Como fecho para todos de uma vez?', resposta: 'Em Nova, escolha Todos no lugar do profissional. Essa opção aparece para quem gerencia a equipe.', secao: 'registrar' },
    { pergunta: 'Marquei uma ausência. Os clientes que já estavam marcados foram cancelados?', resposta: 'Não. A ausência só impede novas marcações. Remarque ou cancele esses clientes pela agenda.', secao: 'marcados' },
    { pergunta: 'Como desfaço uma ausência marcada errada?', resposta: 'Toque na lixeira do card e confirme. Os horários voltam ao site na hora.', secao: 'apagar' },
    { pergunta: 'Quantos dias de folga um profissional tirou?', resposta: 'Escolha o período e veja o número de dias ao lado do nome dele. Dá para procurar pelo motivo, como folga.', secao: 'consultar' },
    { pergunta: 'Por que não consigo marcar ausência para um colega?', resposta: 'Seu acesso permite cuidar só da própria agenda. O dono pode mudar isso em Equipe.', secao: 'quem-pode' },
  ],
}
