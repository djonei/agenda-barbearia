import { test } from 'node:test'
import assert from 'node:assert/strict'
import { comRobo, grupoDoProspect, naListaVerDepois, type Prospect } from '../src/lib/prospeccao'

const pronto = {
  status: 'novo',
  demo_slug: null,
  ficha_pronta: '2026-12-17',
  ficha_pedida_em: null,
  website_kind: null,
  robo_pausado: false,
  excluido_em: null,
  ver_depois_em: null,
  whatsapp_jid: null,
  whatsapp_conferido: 'tem',
  whatsapp_numero: '47999990001',
  whatsapp_ficha: '47999990001',
  phone: '(47) 99999-0001',
} as unknown as Prospect
const p = (m: Partial<Prospect>) => ({ ...pronto, ...m }) as Prospect

test('pronto para demo marcado Ver depois: continua em Sua vez, na lista Ver depois', () => {
  const x = p({ ver_depois_em: '2026-12-17T19:00:00Z' })
  assert.equal(grupoDoProspect(x), 'suavez')
  assert.equal(naListaVerDepois(x), true)
  assert.equal(naListaVerDepois(p({})), false)
})

test('demo criada aguardando revisão também pode ficar em Ver depois', () => {
  const x = p({ ver_depois_em: '2026-12-17T19:00:00Z', status: 'demo_criada', demo_slug: 'x', robo_pausado: true })
  assert.equal(grupoDoProspect(x), 'suavez')
  assert.equal(naListaVerDepois(x), true)
})

test('com o robô: não fica em Ver depois mesmo com a marca', () => {
  const x = p({ ver_depois_em: '2026-12-17T19:00:00Z', status: 'demo_criada', demo_slug: 'x', robo_pausado: false })
  assert.equal(comRobo(x), true)
  assert.equal(naListaVerDepois(x), false)
})

test('sem WhatsApp vale mais que Ver depois: fica só em Sem WhatsApp', () => {
  const x = p({ ver_depois_em: '2026-12-17T19:00:00Z', whatsapp_conferido: 'nao_tem' })
  assert.equal(naListaVerDepois(x), false)
})
