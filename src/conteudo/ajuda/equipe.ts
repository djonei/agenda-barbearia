import type { ArtigoAjuda } from '@/lib/ajuda/tipos'

export const equipe: ArtigoAjuda = {
  slug: 'equipe',
  titulo: 'Equipe',
  resumo: 'Quem atende no seu negócio: cadastro, foto, horários de atendimento, serviços, acesso ao painel e comissão.',
  tela: '/admin/equipe',
  videos: [{ arquivo: 'equipe-ef6760a1', titulo: 'Horários de atendimento', cobre: ['horarios'], conferido: 'be3643b7' }],
  palavras: ['equipe', 'funcionário', 'novo profissional', 'contratar', 'expediente', 'horário de atendimento', 'recepcionista', 'login'],
  secoes: [
    {
      id: 'lista',
      titulo: 'A lista da equipe',
      texto: `
Cada card mostra a pessoa, quantos serviços ela faz e se ela tem **acesso ao painel**, com o e-mail usado para entrar. **Dono** e **Inativo** aparecem ao lado do nome.

No topo aparece quantas pessoas estão no site e, se o seu plano tiver limite, quantas ele permite.

Toque no **lápis** para abrir a página da pessoa, com foto, dados, serviços e horários.`,
    },
    {
      id: 'adicionar',
      titulo: 'Adicionar alguém',
      perfis: ['dono'],
      texto: `
1. Toque em **Adicionar**.
2. Escreva o **nome**, do jeito que deve aparecer no site.
3. Se a pessoa vai usar o painel, informe o **e-mail** da conta Google dela. Sem e-mail, ela só aparece no site para os clientes escolherem.
4. Em **Serviços que faz**, escolha **Todos os serviços**, **os mesmos de** alguém da equipe (com os preços dessa pessoa) ou **Nenhum**, para marcar depois.
5. Toque em **Adicionar**.

A página da pessoa abre em seguida. Confira os serviços, envie a foto e acerte os horários de atendimento.

> Se o plano chegou ao limite de pessoas, aparece um aviso. Para ter mais gente, fale com o meunegocio.vip.`,
    },
    {
      id: 'horarios',
      titulo: 'Horários de atendimento',
      texto: `
Na página da pessoa, em **Horários de atendimento**:

1. Marque os **dias** em que ela atende.
2. Em cada dia, marque **Manhã** e/ou **Tarde** e informe o **início** e o **fim** de cada período. O tempo entre os dois, como o almoço, fica fora da agenda.
3. Em **Intervalo**, escolha de quanto em quanto tempo os horários aparecem para o cliente: a cada 15, 30, 45 ou 60 minutos.
4. Toque em **Salvar**, na barra que aparece embaixo da tela.

O serviço precisa terminar até o fim do período. Exemplo: com a tarde terminando às 19h, um serviço de 1 hora pode ser marcado até as 18h.

> Para uma folga ou um dia diferente, use **Ausências** em vez de mudar os horários.`,
    },
    {
      id: 'foto',
      titulo: 'Foto',
      texto: `
Na página da pessoa, toque em **Enviar foto** ou **Trocar foto** e escolha uma imagem. A foto aparece no site, no cartão de quem atende.`,
    },
    {
      id: 'servicos',
      titulo: 'Serviços da pessoa',
      texto: `
Na página da pessoa, em **Serviços**, marque o que ela faz. Use **Marcar todos** para marcar tudo de uma vez.

Se ela cobra diferente ou demora mais em algum serviço, toque em **Preço ou duração diferente?** e preencha. Para voltar ao valor normal, toque em **Usar o do serviço**. No fim, toque em **Salvar serviços**.`,
    },
    {
      id: 'acesso',
      titulo: 'Acesso ao painel',
      texto: `
Quem tem e-mail cadastrado entra no painel com a conta Google desse e-mail. Cada pessoa sempre vê a própria agenda e pode mudar a própria foto, os próprios horários e os serviços que faz.

Na página de cada pessoa, o dono escolhe o **acesso à agenda**:
- **Só a própria agenda**: vê e mexe apenas nos próprios agendamentos.
- **Vê a agenda da equipe**: consulta os horários dos colegas, sem o telefone dos clientes e sem alterar nada.
- **Gerencia a agenda da equipe**: marca, cancela e lança ausências para qualquer pessoa da equipe.

Se a pessoa estiver com o painel aberto, a mudança aparece quando ela recarregar a página.`,
    },
    {
      id: 'recepcao',
      titulo: 'Recepção e outros acessos',
      texto: `
Para quem usa o painel mas **não atende**, como uma recepcionista. Essas pessoas não aparecem na agenda nem no site e não contam no limite do plano.

Para dar acesso, o dono toca em **Adicionar** nessa parte da tela, informa o **nome** e o **e-mail** da conta Google da pessoa e escolhe se ela **vê** ou **gerencia** a agenda da equipe. Dá para mudar o acesso depois, na própria lista, ou tirar o acesso na lixeira.`,
    },
    {
      id: 'comissao',
      titulo: 'Comissão',
      perfis: ['dono'],
      texto: `
Na página da pessoa, em **Comissão**, informe o **percentual** sobre o valor dos atendimentos e toque em **Salvar**. Deixe em branco para quem não recebe comissão.

O valor da comissão aparece em **Relatórios**, junto com o quanto cada um faturou.`,
    },
    {
      id: 'desativar',
      titulo: 'Desativar ou remover',
      perfis: ['dono'],
      texto: `
- **Desativar:** a pessoa sai do site, mas continua na lista como **Inativo**. Use para quem vai ficar um tempo longe. Para voltar, toque em **Ativar**.
- **Remover:** toque na lixeira e confirme. Se a pessoa já tem atendimentos no histórico, ela é desativada em vez de removida, para guardar esse histórico.

Antes de desativar ou remover, cancele ou remarque na **Agenda** os horários que ela ainda tem marcados. Enquanto houver algum, aparece um aviso. O cadastro do dono não pode ser removido.`,
    },
    {
      id: 'quem-pode',
      titulo: 'Quem pode mudar',
      texto: `
- Só o **dono** adiciona, desativa e remove pessoas, muda nome e e-mail, define o acesso à agenda e a comissão.
- Cada **profissional** abre a própria página pelo lápis e muda a foto, os horários e os serviços que faz.
- A **recepção** só consulta a lista.`,
    },
  ],
  perguntas: [
    { pergunta: 'Como adiciono um profissional novo?', resposta: 'Toque em Adicionar, informe o nome, o e-mail (se ele for usar o painel) e os serviços que faz.', secao: 'adicionar', perfis: ['dono'] },
    { pergunta: 'Como mudar os dias e horários de atendimento de um profissional?', resposta: 'Toque no lápis da pessoa e ajuste os Horários de atendimento. Depois toque em Salvar.', secao: 'horarios' },
    { pergunta: 'Como deixo o horário de almoço fora da agenda?', resposta: 'Nos horários da pessoa, termine a Manhã na hora do almoço e comece a Tarde na volta.', secao: 'horarios' },
    { pergunta: 'Como faço para os horários aparecerem de 15 em 15 minutos?', resposta: 'Nos horários da pessoa, escolha 15 min em Intervalo e salve.', secao: 'horarios' },
    { pergunta: 'Como coloco a foto do profissional?', resposta: 'Toque no lápis da pessoa e em Enviar foto.', secao: 'foto' },
    { pergunta: 'Como o profissional entra no painel?', resposta: 'Cadastre o e-mail da conta Google dele. Ele entra com essa conta e vê a própria agenda.', secao: 'acesso' },
    { pergunta: 'Como deixo um profissional ver a agenda dos colegas?', resposta: 'Na página dele, em Acesso à agenda, escolha Vê a agenda da equipe ou Gerencia a agenda da equipe.', secao: 'acesso', perfis: ['dono'] },
    { pergunta: 'Como dou acesso para a recepcionista?', resposta: 'Em Recepção e outros acessos, toque em Adicionar e informe o nome e o e-mail da conta Google dela.', secao: 'recepcao', perfis: ['dono'] },
    { pergunta: 'Como defino a comissão de um profissional?', resposta: 'Toque no lápis da pessoa e informe o percentual em Comissão.', secao: 'comissao', perfis: ['dono'] },
    { pergunta: 'Um profissional saiu. Como tiro ele do site?', resposta: 'Cancele ou remarque os horários marcados dele e depois toque em Desativar ou na lixeira.', secao: 'desativar', perfis: ['dono'] },
    { pergunta: 'Por que não consigo desativar um profissional?', resposta: 'Ele ainda tem horários marcados. Cancele ou remarque esses horários na Agenda antes.', secao: 'desativar', perfis: ['dono'] },
    { pergunta: 'Por que não consigo adicionar mais gente?', resposta: 'Seu plano chegou ao limite de pessoas. Fale com o meunegocio.vip para mudar de plano.', secao: 'adicionar', perfis: ['dono'] },
  ],
}
