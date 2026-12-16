import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pedidoDeEndereco } from '../robo-whatsapp/src/pedidos.js'

test('reconhece o pedido de nome de site da página Como funciona', () => {
  assert.equal(
    pedidoDeEndereco('Olá! Sou da Tatiane Nunes Esmalteria e quero o endereço www.tatianenunes.com.br para o meu site.'),
    'tatianenunes.com.br',
  )
  assert.equal(pedidoDeEndereco('quero o endereco WWW.Studio-Tati.com.br'), 'studio-tati.com.br')
})

test('mensagem comum não é pedido de nome de site', () => {
  assert.equal(pedidoDeEndereco('Qual o endereço do site?'), null)
  assert.equal(pedidoDeEndereco('quero o endereço da barbearia, onde fica?'), null)
  assert.equal(pedidoDeEndereco(''), null)
})
