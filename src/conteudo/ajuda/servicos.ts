import type { ArtigoAjuda } from '@/lib/ajuda/tipos'

export const servicos: ArtigoAjuda = {
  slug: 'servicos',
  titulo: 'Serviços',
  resumo: 'Cadastre os serviços com preço e duração e marque quem faz cada um. É o que o cliente escolhe no site.',
  tela: '/admin/servicos',
  videos: [{ arquivo: 'servicos-2b4d532e', titulo: 'Cadastrar um serviço', cobre: ['cadastrar'], conferido: 'd3e8f904' }],
  palavras: ['serviço', 'preço', 'tabela de preços', 'valor do corte', 'procedimento', 'cardápio'],
  secoes: [
    {
      id: 'como-funciona',
      titulo: 'Como funciona',
      texto: `
Cada serviço é cadastrado **uma vez** para o negócio todo, com nome, duração e preço. Dentro dele, você marca **quem faz**. Se alguém cobra diferente ou demora mais, dá para colocar um preço ou uma duração só para essa pessoa.

Cada card da lista mostra:
- a **duração** e, se houver, o **intervalo** depois do atendimento;
- o **preço**;
- **quem faz**, ou "Todos fazem";
- os preços e as durações diferentes de alguém, quando existem.

> Serviço que ninguém faz aparece em vermelho e **não aparece no site**. Marque pelo menos uma pessoa nele.`,
    },
    {
      id: 'cadastrar',
      titulo: 'Cadastrar um serviço',
      perfis: ['dono'],
      texto: `
1. Toque em **Novo**.
2. Preencha o **nome**, a **duração** em minutos e o **preço**.
3. Se precisar de um tempo livre depois do atendimento, escolha o **intervalo**. Veja mais abaixo.
4. Se quiser, escreva uma **descrição**. Ela aparece para o cliente quando ele escolhe o serviço.
5. Em **Quem faz**, marque cada pessoa que faz o serviço.
6. Toque em **Salvar**.`,
    },
    {
      id: 'preco-diferente',
      titulo: 'Preço ou duração diferente para alguém',
      texto: `
Em **Quem faz**, cada pessoa marcada tem dois campos: **preço** e **duração**. Deixe em branco para usar os valores do serviço, ou preencha só o que for diferente para ela.

O cliente vê no site o preço e a duração de quem ele escolheu.

> A mesma coisa pode ser feita na página da pessoa, em **Equipe**, tocando no lápis.`,
    },
    {
      id: 'intervalo',
      titulo: 'Intervalo depois do atendimento',
      texto: `
É um tempo livre logo depois do serviço, para limpar o espaço ou preparar o próximo atendimento. O próximo cliente **só pode marcar depois desse tempo**.

Exemplo: uma escova de 60 minutos com 15 minutos de intervalo ocupa a agenda por 1 hora e 15 minutos.`,
    },
    {
      id: 'mudar-preco',
      titulo: 'Mudar o preço',
      perfis: ['dono'],
      texto: `
Toque no serviço, troque o preço e toque em **Salvar**. O novo preço vale para os **próximos agendamentos**.

Os horários que já estavam marcados continuam com o preço da época em que foram marcados, e é esse preço que entra nos **Relatórios**.`,
    },
    {
      id: 'tirar-do-site',
      titulo: 'Tirar um serviço do site ou excluir',
      perfis: ['dono'],
      texto: `
- **Parar de oferecer por um tempo:** abra o serviço, desmarque **Ativo** e salve. Ele sai do site e fica na lista marcado como **Inativo**. Para voltar, marque **Ativo** de novo.
- **Excluir de vez:** abra o serviço, toque em **Excluir serviço** e confirme.

Um serviço que já teve agendamentos não pode ser excluído, para não perder o histórico. Nesse caso, desmarque **Ativo**.`,
    },
    {
      id: 'profissional',
      titulo: 'Marcar os serviços que você faz',
      perfis: ['profissional'],
      texto: `
Os serviços são cadastrados pelo dono. Você só marca o que faz:

1. Toque no serviço.
2. Marque **Faço este serviço**.
3. Se foi combinado com o dono, preencha um **preço** ou uma **duração** só sua. Em branco, valem os do serviço.
4. Toque em **Salvar**.`,
    },
    {
      id: 'quem-pode',
      titulo: 'Quem pode mudar',
      texto: `
- O **dono** cadastra, muda e exclui serviços e marca quem faz cada um.
- Cada **profissional** marca os serviços que faz e, se combinado, o preço e a duração dele.
- A **recepção** só consulta.`,
    },
  ],
  perguntas: [
    { pergunta: 'Como cadastro um serviço novo?', resposta: 'Toque em Novo, preencha nome, duração e preço, marque quem faz e toque em Salvar.', secao: 'cadastrar', perfis: ['dono'] },
    { pergunta: 'Como mudo o preço de um serviço?', resposta: 'Toque no serviço, troque o preço e salve. O novo preço vale para os próximos agendamentos.', secao: 'mudar-preco', perfis: ['dono'] },
    { pergunta: 'Mudei o preço. Os horários já marcados mudam também?', resposta: 'Não. Eles ficam com o preço da época em que foram marcados.', secao: 'mudar-preco', perfis: ['dono'] },
    { pergunta: 'Um profissional cobra mais caro. Como faço?', resposta: 'Abra o serviço e, em Quem faz, preencha o preço só para essa pessoa.', secao: 'preco-diferente' },
    { pergunta: 'Por que um serviço não aparece no site?', resposta: 'Ou ninguém está marcado em Quem faz, ou ele está Inativo. Abra o serviço e confira.', secao: 'como-funciona' },
    { pergunta: 'Como deixo um tempo livre depois de cada atendimento?', resposta: 'Abra o serviço e escolha o Intervalo depois do atendimento.', secao: 'intervalo' },
    { pergunta: 'Como paro de oferecer um serviço sem perder o histórico?', resposta: 'Abra o serviço, desmarque Ativo e salve. Ele sai do site e o histórico fica.', secao: 'tirar-do-site', perfis: ['dono'] },
    { pergunta: 'Por que não consigo excluir um serviço?', resposta: 'Ele já teve agendamentos. Desmarque Ativo para tirá-lo do site.', secao: 'tirar-do-site', perfis: ['dono'] },
    { pergunta: 'Como marco os serviços que eu faço?', resposta: 'Toque no serviço, marque Faço este serviço e salve.', secao: 'profissional', perfis: ['profissional'] },
  ],
}
