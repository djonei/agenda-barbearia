import { test } from 'node:test'
import assert from 'node:assert/strict'
import { foneBrasil, numerosDeContato, prioridadeDaConferencia } from '../robo-whatsapp/src/contato.js'

test('confere primeiro o WhatsApp da ficha e depois o telefone do Google (fixo também)', () => {
  assert.deepEqual(numerosDeContato({ whatsapp_ficha: '47997587530', phone: '(47) 3355-8131' }), ['47997587530', '4733558131'])
  assert.deepEqual(numerosDeContato({ whatsapp_ficha: null, phone: '(47) 3044-7002' }), ['4730447002'])
})

test('número repetido entra uma vez; sem número nenhum devolve lista vazia', () => {
  assert.deepEqual(numerosDeContato({ whatsapp_ficha: '5547999990001', phone: '(47) 99999-0001' }), ['47999990001'])
  assert.deepEqual(numerosDeContato({ whatsapp_ficha: null, phone: null }), [])
  assert.equal(foneBrasil('123'), null)
})

test('demo criada é conferida antes de ficha pronta, que vem antes do resto', () => {
  assert.equal(prioridadeDaConferencia({ status: 'demo_criada' }), 0)
  assert.equal(prioridadeDaConferencia({ status: 'novo', ficha_pronta: '2026-12-17' }), 1)
  assert.equal(prioridadeDaConferencia({ status: 'novo', ficha_pronta: null }), 2)
})
