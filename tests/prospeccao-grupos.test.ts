import { test } from 'node:test'
import assert from 'node:assert/strict'
import { grupoDoProspect, type Prospect } from '../src/lib/prospeccao'

const base = {
  status: 'novo', demo_slug: null, ficha_pronta: null, ficha_pedida_em: null, robo_pausado: false,
  website_kind: 'none', whatsapp_jid: null, phone: '(47) 99999-0001', excluido_em: null,
} as unknown as Prospect
const p = (m: Partial<Prospect>) => ({ ...base, ...m }) as Prospect

test('sem ficha e ficha pedida: em preparo', () => {
  assert.equal(grupoDoProspect(p({})), 'preparo')
  assert.equal(grupoDoProspect(p({ ficha_pedida_em: '2026-12-17' })), 'preparo')
})

test('pronto para demo, revisão e conversa com o Djonei: sua vez', () => {
  assert.equal(grupoDoProspect(p({ ficha_pronta: '2026-12-17' })), 'suavez')
  assert.equal(grupoDoProspect(p({ status: 'demo_criada', demo_slug: 'x', robo_pausado: true })), 'suavez')
  assert.equal(grupoDoProspect(p({ status: 'respondeu', robo_pausado: true, whatsapp_jid: '5547@s' })), 'suavez')
  assert.equal(grupoDoProspect(p({ status: 'reuniao', whatsapp_jid: '5547@s' })), 'suavez')
})

test('demo liberada para celular e conversa do robô: com o robô', () => {
  assert.equal(grupoDoProspect(p({ status: 'demo_criada', demo_slug: 'x' })), 'robo')
  assert.equal(grupoDoProspect(p({ status: 'mensagem_enviada', whatsapp_jid: '5547@s' })), 'robo')
})

test('telefone fixo ou sem WhatsApp: o robô não manda, é sua vez', () => {
  assert.equal(grupoDoProspect(p({ status: 'demo_criada', demo_slug: 'x', phone: '(47) 3333-0001' })), 'suavez')
  assert.equal(grupoDoProspect(p({ status: 'mensagem_enviada', whatsapp_jid: 'sem_whatsapp' })), 'suavez')
})

test('encerrados, excluídos e concorrentes', () => {
  assert.equal(grupoDoProspect(p({ status: 'cliente' })), 'encerrados')
  assert.equal(grupoDoProspect(p({ status: 'perdido' })), 'encerrados')
  assert.equal(grupoDoProspect(p({ excluido_em: '2026-12-17' })), null)
  assert.equal(grupoDoProspect(p({ website_kind: 'concorrente' })), null)
})
