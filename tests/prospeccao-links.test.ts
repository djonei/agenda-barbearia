import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mensagemDeLinks } from '../src/lib/prospeccao'

const SITE = 'https://www.meunegocio.vip'
const base = { demo_slug: 'linda-e-leve', contato_nome: null, profissionais: [{ nome: 'Deise', dono: true }], business: null }

test('links da demo com a dona da ficha na saudação', () => {
  assert.equal(
    mensagemDeLinks(base, SITE),
    [
      'Deise:',
      '',
      'Página de trabalho e configuração:',
      'https://www.meunegocio.vip/linda-e-leve/admin/agenda',
      '',
      'Site que o cliente agenda:',
      'https://www.meunegocio.vip/linda-e-leve',
      '',
      'Como funciona e informações:',
      'https://www.meunegocio.vip/linda-e-leve/como-funciona',
    ].join('\n'),
  )
})

test('nome do contato vem antes da dona; sem nome, sem saudação', () => {
  assert.ok(mensagemDeLinks({ ...base, contato_nome: 'Mari' }, SITE)!.startsWith('Mari:\n\nPágina'))
  assert.ok(mensagemDeLinks({ ...base, profissionais: null }, SITE)!.startsWith('Página de trabalho'))
})

test('domínio próprio: o site fica na raiz e os outros caminhos levam o slug', () => {
  const m = mensagemDeLinks({ ...base, business: { id: '1', name: 'x', status: 'active', custom_domain: 'lindaeleve.com.br' } }, SITE)!
  assert.ok(m.includes('\nhttps://lindaeleve.com.br\n'))
  assert.ok(m.includes('https://lindaeleve.com.br/linda-e-leve/admin/agenda'))
  assert.ok(m.endsWith('https://lindaeleve.com.br/linda-e-leve/como-funciona'))
})

test('sem demo, sem mensagem', () => {
  assert.equal(mensagemDeLinks({ ...base, demo_slug: null }, SITE), null)
})
