import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comRobo, esperandoConferencia, naListaSemWhatsApp, numeroDoCartao, semWhatsApp, type Prospect } from '../src/lib/prospeccao'

const base = {
  status: 'demo_criada',
  demo_slug: 'x',
  robo_pausado: false,
  whatsapp_jid: null,
  whatsapp_conferido: null,
  whatsapp_numero: null,
  whatsapp_ficha: null,
  phone: '(47) 3355-8131',
} as unknown as Prospect
const p = (m: Partial<Prospect>) => ({ ...base, ...m }) as Prospect

test('fixo com WhatsApp da ficha conferido: vai para o robô e o cartão mostra o número do WhatsApp', () => {
  const x = p({ whatsapp_conferido: 'tem', whatsapp_numero: '47997587530', whatsapp_ficha: '47997587530' })
  assert.equal(comRobo(x), true)
  assert.equal(numeroDoCartao(x), '47997587530')
})

test('conferido sem WhatsApp: fica com você, na lista Sem WhatsApp, com o fixo para ligar', () => {
  const x = p({ whatsapp_conferido: 'nao_tem' })
  assert.equal(comRobo(x), false)
  assert.equal(semWhatsApp(x), true)
  assert.equal(naListaSemWhatsApp(x), true)
  assert.equal(numeroDoCartao(x), '(47) 3355-8131')
})

test('só fixo e ainda sem conferência: espera o robô antes de gerar a demo', () => {
  assert.equal(esperandoConferencia(p({ status: 'novo', demo_slug: null })), true)
  assert.equal(esperandoConferencia(p({ status: 'novo', demo_slug: null, whatsapp_ficha: '47999990001' })), false)
})

test('com conversa aberta, a conferência antiga não tira o negócio do robô', () => {
  const x = p({ status: 'mensagem_enviada', whatsapp_jid: '5547999990001@s.whatsapp.net', whatsapp_conferido: 'nao_tem' })
  assert.equal(semWhatsApp(x), false)
  assert.equal(comRobo(x), true)
})
