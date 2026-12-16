import { config } from './config.js'

/** Primeira mensagem ao responsável que alguém da equipe indicou. */
export function mensagemIndicado(p) {
  const nome = p.contato_nome?.trim().split(/\s+/)[0]
  const negocio = p.business?.name ?? p.name.split(/\s+[-|–]\s+/)[0].trim()
  const quem = p.category === 'barbearia' ? 'o barbeiro' : 'a profissional'
  return (
    `Oi${nome ? `, ${nome}` : ''}, tudo bem? Meu nome é Djonei, sou aqui de Brusque mesmo e trabalho com sites e aplicativos. ` +
    `Falei com a equipe da ${negocio} e me passaram seu contato como responsável. ` +
    `Montei uma demonstração de como ficaria um site de agendamento com o nome de vocês, onde o cliente escolhe ${quem} e marca o horário sozinho pelo celular: ` +
    `${config.site.replace(/^https:\/\//, '')}/${p.demo_slug}\n\n` +
    'É só uma demonstração, nada foi publicado em nome de vocês. Quando tiver um tempinho, dá uma olhada e me conta o que achou?'
  )
}

/** Primeira mensagem: a mesma que o painel de prospecção gera (src/lib/prospeccao.ts, mensagemInicial). */
export function primeiraMensagem(p) {
  const nota = p.rating ? Number(p.rating).toLocaleString('pt-BR', { minimumFractionDigits: 1 }) : null
  const quem = p.category === 'barbearia' ? 'o barbeiro' : 'a profissional'
  const elogio =
    nota && p.reviews
      ? `Vi no Google que vocês têm nota ${nota} com ${p.reviews} avaliações, das melhores da cidade. `
      : `Vi o trabalho de vocês no Google e gostei muito. `
  return (
    `Oi, tudo bem? Meu nome é Djonei, sou aqui de Brusque mesmo e trabalho com sites e aplicativos. ${elogio}` +
    `Montei uma demonstração de como ficaria um site de agendamento com o nome de vocês, onde o cliente escolhe ${quem} e marca o horário sozinho pelo celular: ` +
    `${config.site.replace(/^https:\/\//, '')}/${p.demo_slug}\n\n` +
    'É só uma demonstração, nada foi publicado em nome de vocês. Quando tiver um tempinho, dá uma olhada e me conta o que achou?'
  )
}
