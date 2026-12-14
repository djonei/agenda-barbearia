import { config } from './config.js'

/** Primeira mensagem: a mesma que o painel de prospecção gera (src/lib/prospeccao.ts, mensagemInicial). */
export function primeiraMensagem(p) {
  const nome = p.business?.name ?? p.name.split(/\s+[-|–]\s+/)[0].trim()
  const nota = p.rating ? Number(p.rating).toLocaleString('pt-BR', { minimumFractionDigits: 1 }) : null
  const quem = p.category === 'barbearia' ? 'o barbeiro' : 'a profissional'
  const elogio =
    nota && p.reviews
      ? `Vi que a ${nome} tem nota ${nota} com ${p.reviews} avaliações no Google, das melhores de Brusque. `
      : `Vi a ${nome} no Google e gostei muito do trabalho de vocês. `
  return (
    `Oi, tudo bem? ${elogio}` +
    `Montei uma demonstração de como ficaria um site de agendamento com o nome de vocês, onde o cliente escolhe ${quem} e marca o horário sozinho pelo celular: ` +
    `${config.site.replace(/^https:\/\//, '')}/${p.demo_slug}\n\n` +
    'É só uma demonstração, nada foi publicado em nome de vocês. Posso te mostrar como funciona?'
  )
}
