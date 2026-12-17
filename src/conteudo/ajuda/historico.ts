import type { ArtigoAjuda } from '@/lib/ajuda/tipos'

export const historico: ArtigoAjuda = {
  slug: 'historico',
  titulo: 'Histórico',
  resumo: 'Quem mudou o quê nas configurações do painel, e quando: preços, horários, equipe, comissão, ausências, site e regras.',
  tela: '/admin/historico',
  perfis: ['dono', 'profissional'],
  palavras: ['histórico', 'alterações', 'quem mudou', 'quem alterou', 'quem mexeu', 'registro', 'log', 'auditoria', 'mudanças'],
  secoes: [
    {
      id: 'o-que-aparece',
      titulo: 'O que fica registrado',
      texto: `
Toda mudança feita no painel fica guardada por **2 anos**, com quem fez, o dia e a hora, e o valor **antes** e **depois** (o antigo aparece riscado):

- **Meu site**: nome, frase, descrição, cores, tema, logo, ícone, capa, endereço e contatos.
- **Regras de agendamento**: antecedência, até quando a agenda fica aberta, prazo para o cliente cancelar e as formas de confirmar.
- **Serviços**: serviço criado, excluído ou alterado (preço, duração, intervalo, se aparece no site) e o preço ou a duração própria de cada profissional.
- **Equipe**: profissional cadastrado, removido, pausado, nome, foto, e-mail de acesso e o que cada um vê na agenda.
- **Horários** de atendimento de cada profissional, dia a dia.
- **Comissão** de cada profissional.
- **Ausências** lançadas ou apagadas.

Também ficam registradas as mudanças feitas pelo **assistente** da Ajuda (com o selo **pelo assistente**) e pelo **suporte** do meunegocio.vip (aparece como **Suporte meunegocio.vip**).

> Agendamentos de clientes e observações sobre clientes não entram aqui: eles ficam na **Agenda** e em **Clientes**.`,
    },
    {
      id: 'filtros',
      titulo: 'Filtrar por período, assunto e pessoa',
      texto: `
- **Período**: toque em **Últimos 7 dias**, **Últimos 30 dias** ou **Últimos 90 dias**. Para outras datas, toque em **Escolher datas** (até 1 ano).
- **Assunto**: toque em **Meu site**, **Serviços**, **Equipe** etc. Ao lado de cada um aparece quantas mudanças houve. **Tudo** mostra todas.
- **Quem fez**: escolha a pessoa na lista. A lista só aparece quando mais de uma pessoa mudou algo no período.

Uma ação que mexeu em várias coisas de uma vez (por exemplo, o horário da semana inteira ou uma ausência de vários dias) aparece num cartão só. Toque em **Ver tudo** para ver cada mudança.`,
    },
    {
      id: 'atalhos',
      titulo: 'Atalho nas outras telas',
      texto: `
Em **Meu site**, **Regras de agendamento**, **Serviços**, **Equipe** e **Ausências**, o **relógio** ao lado do título abre o histórico já filtrado por aquele assunto.

O relógio do topo de **Meu site** mostra juntos **Meu site** e **Regras de agendamento**. A escolha de **Como o cliente confirma o horário** fica em **Regras de agendamento**.

Na página de um profissional, em **Equipe**, o relógio mostra só o que diz respeito a ele: horários, serviços, comissão, ausências e acesso. Para ver tudo de novo, toque no **✕** ao lado do nome dele.`,
    },
    {
      id: 'quem-ve',
      titulo: 'Quem vê o histórico',
      texto: `
- O **dono** vê tudo.
- Cada **profissional** vê só o que diz respeito a ele, mesmo quando outra pessoa fez a mudança: os próprios horários, serviços, comissão, ausências e acesso.
- A **recepção** não vê o histórico.`,
    },
  ],
  perguntas: [
    { pergunta: 'Quem mudou o preço do serviço?', resposta: 'Abra Histórico e toque em Serviços. Cada mudança mostra quem fez, quando, e o preço antes e depois.', secao: 'filtros' },
    { pergunta: 'Quem mexeu no horário de um profissional?', resposta: 'Na página do profissional em Equipe, toque no relógio ao lado do nome, ou abra Histórico e toque em Horários.', secao: 'atalhos' },
    { pergunta: 'Como vejo o que uma pessoa alterou?', resposta: 'No Histórico, escolha a pessoa em Quem fez.', secao: 'filtros', perfis: ['dono'] },
    { pergunta: 'Por quanto tempo o histórico fica guardado?', resposta: 'Por 2 anos.', secao: 'o-que-aparece' },
    { pergunta: 'O histórico mostra os agendamentos cancelados?', resposta: 'Não. O histórico é das configurações. Os agendamentos ficam na Agenda.', secao: 'o-que-aparece' },
    { pergunta: 'O que é o selo pelo assistente?', resposta: 'A mudança foi feita pelo assistente da Ajuda, depois que alguém tocou em Confirmar.', secao: 'o-que-aparece' },
    { pergunta: 'A recepção vê o histórico?', resposta: 'Não. Só o dono vê tudo e cada profissional vê o que diz respeito a ele.', secao: 'quem-ve' },
  ],
}
