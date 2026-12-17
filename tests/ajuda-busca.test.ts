import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buscarAjuda, normalizar, palavras } from '../src/lib/ajuda/busca'
import { ARTIGOS } from '../src/conteudo/ajuda'

/** O primeiro resultado leva ao artigo e à seção esperados */
function primeiro(consulta: string, artigo: string, secao?: string) {
  const r = buscarAjuda(consulta, ARTIGOS, 'dono')
  assert.ok(r.length > 0, `sem resultado para "${consulta}"`)
  const destino = `${r[0].artigo.slug}${r[0].secao ? `#${r[0].secao}` : ''}`
  assert.ok(
    r[0].artigo.slug === artigo && (!secao || r[0].secao === secao),
    `"${consulta}": esperado ${artigo}${secao ? `#${secao}` : ''}, veio ${destino} (${r[0].titulo})`,
  )
}

/** O destino esperado está entre os 3 primeiros */
function entre3(consulta: string, artigo: string, secao: string) {
  const r = buscarAjuda(consulta, ARTIGOS, 'dono').slice(0, 3)
  assert.ok(r.some((x) => x.artigo.slug === artigo && x.secao === secao), `"${consulta}": ${artigo}#${secao} fora dos 3 primeiros`)
}

test('normaliza acento, maiúscula e pontuação', () => {
  assert.equal(normalizar('Ausência, Férias!'), 'ausencia ferias')
  assert.deepEqual(palavras('Como eu faço quando o cliente não veio?'), ['cliente', 'falta'])
})

test('perguntas do dia a dia levam à seção certa', () => {
  primeiro('quem mudou o preço do corte', 'historico')
  primeiro('quem alterou o horário do Bruno', 'historico')
  primeiro('ver as alterações feitas no painel', 'historico')
  primeiro('como desmarcar um cliente', 'agenda', 'cancelar')
  primeiro('cliente não veio', 'agenda', 'falta')
  primeiro('mudar o horário do cliente', 'agenda', 'remarcar')
  primeiro('marcar corte e barba juntos', 'agenda', 'marcar')
  primeiro('férias do barbeiro', 'ausencias')
  primeiro('bloquear horário de almoço', 'ausencias', 'registrar')
  primeiro('clientes que pararam de vir', 'clientes')
  primeiro('mandar mensagem no zap pro cliente sumido', 'clientes', 'whatsapp')
  primeiro('anotar alergia', 'clientes', 'observacao')
  primeiro('notificação no celular', 'agenda', 'avisos')
  primeiro('não quero receber aviso dos colegas', 'agenda', 'avisos')
  primeiro('receber só cancelamento no celular', 'agenda', 'avisos')
  primeiro('desligar notificação de remarcação', 'agenda', 'avisos')
  primeiro('fechar no feriado', 'agenda', 'feriados')
  primeiro('como eu marco um horario', 'agenda', 'marcar')
  entre3('cliente não aparece na lista', 'clientes', 'lista')
})

test('telas de serviços, equipe, relatórios e meu site', () => {
  primeiro('mudar o preço do corte', 'servicos', 'mudar-preco')
  primeiro('barbeiro cobra mais caro', 'servicos', 'preco-diferente')
  primeiro('serviço não aparece no site', 'servicos', 'como-funciona')
  primeiro('tempo para limpar entre clientes', 'servicos', 'intervalo')
  primeiro('contratei um barbeiro novo', 'equipe', 'adicionar')
  primeiro('mudar horário de atendimento do barbeiro', 'equipe', 'horarios')
  primeiro('dar acesso para recepcionista', 'equipe', 'recepcao')
  primeiro('funcionário saiu da empresa', 'equipe', 'desativar')
  primeiro('quanto faturei no mês', 'relatorios', 'resumo')
  primeiro('qual serviço vende mais', 'relatorios', 'graficos')
  primeiro('trocar a foto do site', 'meu-site', 'capa')
  primeiro('trocar a logomarca', 'meu-site', 'logo')
  primeiro('mudar o site para fundo claro', 'meu-site', 'tema')
  primeiro('deixar o site escuro', 'meu-site', 'tema')
  primeiro('mudar o tema do site', 'meu-site', 'tema')
  primeiro('colocar minha logo no site', 'meu-site', 'logo')
  primeiro('trocar o ícone do app', 'meu-site', 'icone')
  primeiro('icone na tela do celular', 'meu-site', 'icone')
  primeiro('celular mostra o ícone antigo', 'meu-site', 'icone')
  primeiro('cliente marcando em cima da hora', 'meu-site', 'regras')
  primeiro('limitar agendamento em 21 dias', 'meu-site', 'regras')
  primeiro('quantos dias a frente o cliente pode marcar', 'meu-site', 'regras')
  primeiro('cliente marcar sem criar conta', 'meu-site', 'confirmar')
  primeiro('qr code para imprimir', 'meu-site', 'qr-code')
  primeiro('baixar o qrcode do site', 'meu-site', 'qr-code')
  primeiro('código para colar no balcão', 'meu-site', 'qr-code')
})

test('recepção não recebe resultado de relatórios nem de meu site', () => {
  const r = buscarAjuda('quanto faturei no mês', ARTIGOS, 'recepcao')
  assert.ok(r.every((x) => x.artigo.slug !== 'relatorios' && x.artigo.slug !== 'meu-site'))
})

test('aceita erro de digitação e palavra pela metade', () => {
  primeiro('remarcr', 'agenda', 'remarcar')
  primeiro('ausensia', 'ausencias')
  entre3('faltosos', 'clientes', 'situacao')
})

test('busca sem sentido não traz nada', () => {
  assert.equal(buscarAjuda('xyzw qwerty', ARTIGOS, 'dono').length, 0)
  assert.equal(buscarAjuda('como o de', ARTIGOS, 'dono').length, 0)
})

test('toda pergunta aponta para uma seção que existe', () => {
  for (const a of ARTIGOS) {
    const ids = new Set(a.secoes.map((s) => s.id))
    for (const p of a.perguntas) assert.ok(ids.has(p.secao), `${a.slug}: "${p.pergunta}" aponta para #${p.secao}`)
    assert.equal(new Set(ARTIGOS.map((x) => x.slug)).size, ARTIGOS.length, 'slug repetido')
  }
})
