import { test } from 'node:test'
import assert from 'node:assert/strict'
import { semImagens, type Prospect } from '../src/lib/prospeccao'

const demo = (b: Partial<NonNullable<Prospect['business']>>, status = 'demo_criada') =>
  ({ status, business: { id: 'x', name: 'X', status: 'demo', custom_domain: null, logo_options: ['l1'], icone_url: 'i1', ...b } }) as unknown as Prospect

test('demo com logos e ícone: completa', () => assert.equal(semImagens(demo({})), false))
test('demo sem logos gravadas: Sem imagens', () => assert.equal(semImagens(demo({ logo_options: null })), true))
test('demo sem ícone: Sem imagens', () => assert.equal(semImagens(demo({ icone_url: null })), true))
test('encerrado ou sem demo: sem selo', () => {
  assert.equal(semImagens(demo({ logo_options: null }, 'perdido')), false)
  assert.equal(semImagens({ status: 'novo', business: null } as unknown as Prospect), false)
})
