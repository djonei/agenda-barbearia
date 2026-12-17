import type { ArtigoAjuda } from '@/lib/ajuda/tipos'

export const clientes: ArtigoAjuda = {
  slug: 'clientes',
  titulo: 'Clientes',
  resumo: 'Sua lista de clientes, montada sozinha pela agenda: quem vem sempre, quem está sumido, histórico e WhatsApp.',
  tela: '/admin/clientes',
  videos: [{ arquivo: 'clientes-a18e2a1a', titulo: 'A ficha do cliente', cobre: ['ficha'], conferido: '60b3cc1a' }],
  palavras: ['clientes', 'lista de clientes', 'cadastro de clientes', 'fidelidade', 'quem sumiu'],
  secoes: [
    {
      id: 'lista',
      titulo: 'De onde vem a lista',
      texto: `
Você não precisa cadastrar ninguém: a lista é montada sozinha a partir da agenda. **Cada telefone é um cliente**, juntando todos os horários marcados com aquele número, pelo site ou pela equipe.

Agendamentos sem telefone não entram na lista. Por isso, vale anotar o telefone ao marcar pelo painel.

Quem gerencia a agenda da equipe vê todos os clientes do negócio. Os demais veem só os clientes que atenderam.`,
    },
    {
      id: 'situacao',
      titulo: 'O que significa cada situação',
      texto: `
A situação é calculada pelo ritmo de cada cliente, comparando o tempo desde a última visita com o intervalo em que ele costuma voltar:

- **Novo**: ainda não veio ou veio uma vez só.
- **Frequente**: está vindo no ritmo de sempre.
- **Atrasado**: já passou do tempo em que costuma voltar e não tem horário marcado.
- **Sumiu**: faz bem mais tempo que o normal que não vem e não tem horário marcado.

Na prática, o cliente fica **atrasado** quando passa uma vez e meia do intervalo de costume, com pelo menos 14 dias. Ele **sumiu** quando passa o dobro, com pelo menos 30 dias, ou 60 dias para quem veio uma vez só.

Quem tem horário marcado nunca aparece como atrasado ou sumido.

O filtro **Faltosos** mostra quem faltou 2 vezes ou mais.`,
    },
    {
      id: 'buscar',
      titulo: 'Buscar, filtrar e ordenar',
      texto: `
- Procure pelo **nome** ou por parte do **telefone**.
- Use os filtros **Sumiram**, **Atrasados**, **Novos**, **Frequentes** e **Faltosos**. Cada um mostra quantos clientes tem.
- Ordene por **Última visita**, **Mais visitas**, **Mais gastou** ou **Nome**.`,
    },
    {
      id: 'ficha',
      titulo: 'A ficha do cliente',
      texto: `
Toque num cliente para ver:
- quantas visitas fez e quanto já gastou;
- de quantos em quantos dias costuma voltar;
- a última visita, o próximo horário marcado e desde quando é cliente;
- quantas faltas e quantos cancelamentos teve;
- o serviço e o profissional de costume.

No **Histórico** estão todos os horários do cliente, com a situação de cada um: atendido, faltou, cancelado ou marcado. Toque num deles para abrir direto na agenda.`,
    },
    {
      id: 'whatsapp',
      titulo: 'Chamar pelo WhatsApp',
      texto: `
Na ficha, o botão **Conversar no WhatsApp** abre a conversa com um "oi" já escrito, com o nome do cliente e do seu negócio.

Para clientes **atrasados** ou que **sumiram**, o botão vira **Chamar de volta no WhatsApp**. A mensagem já convida o cliente a voltar e leva o link do seu site para ele agendar.

> Você pode mudar a mensagem no WhatsApp antes de enviar. Nada é enviado sozinho.`,
    },
    {
      id: 'observacao',
      titulo: 'Observação',
      texto: `
Use o campo **Observação** da ficha para anotar preferências, alergias ou como o cliente gosta do corte. Depois de escrever, toque em **Salvar**.`,
    },
  ],
  perguntas: [
    { pergunta: 'Como cadastro um cliente?', resposta: 'Não precisa. Todo cliente que marca horário com telefone entra na lista sozinho.', secao: 'lista' },
    { pergunta: 'Por que um cliente não aparece na lista?', resposta: 'Provavelmente os horários dele foram marcados sem telefone. A lista é montada pelos telefones da agenda.', secao: 'lista' },
    { pergunta: 'O que quer dizer cliente atrasado ou que sumiu?', resposta: 'Atrasado já passou do tempo em que costuma voltar. Sumiu faz bem mais tempo que o normal. Os dois estão sem horário marcado.', secao: 'situacao' },
    { pergunta: 'Como vejo quais clientes pararam de vir?', resposta: 'Toque no filtro Sumiram ou Atrasados.', secao: 'buscar' },
    { pergunta: 'Como chamo de volta um cliente sumido?', resposta: 'Abra a ficha dele e toque em Chamar de volta no WhatsApp. A mensagem já vem pronta com o link para agendar.', secao: 'whatsapp' },
    { pergunta: 'Quem são os clientes que mais faltam?', resposta: 'Toque no filtro Faltosos: aparecem os clientes com 2 faltas ou mais.', secao: 'situacao' },
    { pergunta: 'Quais clientes gastam mais?', resposta: 'Ordene a lista por Mais gastou.', secao: 'buscar' },
    { pergunta: 'Como anoto uma preferência ou alergia do cliente?', resposta: 'Abra a ficha, escreva no campo Observação e toque em Salvar.', secao: 'observacao' },
    { pergunta: 'Como vejo todos os horários que um cliente já fez?', resposta: 'Abra a ficha e veja o Histórico. Toque num horário para abrir na agenda.', secao: 'ficha' },
    { pergunta: 'Por que não vejo todos os clientes do negócio?', resposta: 'Seu acesso mostra só os clientes que você atendeu. Quem gerencia a agenda da equipe vê todos.', secao: 'lista' },
  ],
}
