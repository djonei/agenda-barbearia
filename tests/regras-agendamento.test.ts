import { test } from 'node:test'
import assert from 'node:assert/strict'
import { converter, descrever, REGRAS, unidadeDoValor } from '../src/lib/regras-agendamento'

const { antecedencia_minutos: ant, janela_dias: jan, cancelar_ate_horas: can } = REGRAS
const un = (r: typeof ant, id: string) => r.unidades.find((u) => u.id === id)!

test('regras: valor guardado aparece na maior unidade inteira', () => {
  assert.equal(descrever(ant, 90), '90 minutos')
  assert.equal(descrever(ant, 120), '2 horas')
  assert.equal(descrever(ant, 1440), '1 dia')
  assert.equal(descrever(can, 48), '2 dias')
  assert.equal(descrever(can, 30), '30 horas')
  assert.equal(descrever(jan, 21), '21 dias')
  assert.equal(unidadeDoValor(ant, 0).id, 'horas')
})

test('regras: qualquer número dentro da faixa do banco', () => {
  assert.deepEqual(converter(jan, 21, un(jan, 'dias')), { valor: 21 })
  assert.deepEqual(converter(ant, 1.5, un(ant, 'horas')), { valor: 90 })
  assert.deepEqual(converter(ant, 0, un(ant, 'horas')), { valor: 0 })
  assert.deepEqual(converter(can, 3, un(can, 'dias')), { valor: 72 })
  assert.ok('erro' in converter(jan, 0, un(jan, 'dias')), 'agenda aberta mínimo 1 dia')
  assert.ok('erro' in converter(jan, 366, un(jan, 'dias')))
  assert.ok('erro' in converter(ant, 8, un(ant, 'dias')), 'antecedência máximo 7 dias')
  assert.ok('erro' in converter(can, 1.5, un(can, 'horas')), 'horas inteiras')
  assert.ok('erro' in converter(can, -1, un(can, 'horas')))
})
