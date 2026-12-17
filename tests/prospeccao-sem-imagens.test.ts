import { test } from 'node:test'
import assert from 'node:assert/strict'
import { demoNaFila, falhaDasImagens, imagensEmAndamento, semImagens, type Prospect } from '../src/lib/prospeccao'

const demo = (b: Partial<NonNullable<Prospect['business']>>, status = 'demo_criada') =>
  ({ status, business: { id: 'x', name: 'X', status: 'demo', custom_domain: null, logo_options: ['l1'], icone_url: 'i1', ...b } }) as unknown as Prospect

test('demo com logos e ícone: completa', () => assert.equal(semImagens(demo({})), false))
test('demo sem logos gravadas: Sem imagens', () => assert.equal(semImagens(demo({ logo_options: null })), true))
test('demo sem ícone: Sem imagens', () => assert.equal(semImagens(demo({ icone_url: null })), true))
test('encerrado ou sem demo: sem selo', () => {
  assert.equal(semImagens(demo({ logo_options: null }, 'perdido')), false)
  assert.equal(semImagens({ status: 'novo', business: null } as unknown as Prospect), false)
})

const agora = Date.parse('2026-12-17T20:00:00Z')
const andando = (estado: string, minutos: number) =>
  ({ ...demo({ logo_options: null, icone_url: null }), imagens_estado: estado, imagens_erro: null, imagens_desde: new Date(agora - minutos * 60_000).toISOString() }) as unknown as Prospect

test('gerando há 2 min: em andamento, sem o selo Sem imagens', () => {
  const x = andando('logo', 2)
  assert.equal(imagensEmAndamento(x, agora), true)
  assert.equal(semImagens(x, agora), false)
  assert.equal(falhaDasImagens(x, agora), null)
})

test('etapa parada há 7 min: interrompida e Sem imagens', () => {
  const x = andando('icones', 7)
  assert.equal(imagensEmAndamento(x, agora), false)
  assert.equal(semImagens(x, agora), true)
  assert.equal(falhaDasImagens(x, agora), 'interrompida')
})

test('erro gravado pelo servidor aparece como motivo', () => {
  const x = { ...andando('erro', 1), imagens_erro: 'icone:openai: falhou' } as Prospect
  assert.equal(falhaDasImagens(x, agora), 'icone:openai: falhou')
})

const pedido = (estado: string, minutos: number) =>
  ({ status: 'novo', business: null, imagens_estado: estado, imagens_erro: null, imagens_desde: new Date(agora - minutos * 60_000).toISOString() }) as unknown as Prospect

test('Gerar demo na fila: Na fila, sem prazo (a fila pode ser longa)', () => {
  const x = pedido('fila', 30)
  assert.equal(demoNaFila(x), true)
  assert.equal(imagensEmAndamento(x, agora), false)
  assert.equal(falhaDasImagens(x, agora), null)
})

test('demo sendo criada pela fila: em andamento; parada há 7 min: interrompida', () => {
  assert.equal(imagensEmAndamento(pedido('criando', 1), agora), true)
  assert.equal(falhaDasImagens(pedido('criando', 7), agora), 'interrompida')
})

test('falha ao criar a demo na fila: motivo com o prefixo demo:', () => {
  const x = { ...pedido('erro', 1), imagens_erro: 'demo:ficha_incompleta' } as Prospect
  assert.equal(falhaDasImagens(x, agora), 'demo:ficha_incompleta')
  assert.equal(demoNaFila(x), false)
})
