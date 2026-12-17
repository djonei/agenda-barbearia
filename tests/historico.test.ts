import test from 'node:test'
import assert from 'node:assert/strict'
import { agruparHistorico, linhasDaMudanca, textoMinutos, textoValor, tituloDaMudanca, type MudancaConfig } from '../src/lib/historico'

const base = (m: Partial<MudancaConfig>): MudancaConfig => ({
  id: 1, quando: '2026-12-17T14:00:00Z', grupo: 10, area: 'servicos', tabela: 'catalogo_servicos', registro_id: 'x',
  acao: 'alterou', barber_id: null, alvo: 'Corte', antes: null, depois: null, quem_nome: 'Rafael', origem: 'painel', ...m,
})

test('valores no formato do painel', () => {
  assert.equal(textoMinutos(90), '1 h 30 min')
  assert.equal(textoMinutos(1440), '1 dia')
  assert.equal(textoValor('catalogo_servicos', 'price', 45).replace(/\s/g, ' '), 'R$ 45,00')
  assert.equal(textoValor('barbers', 'active', false), 'pausado')
  assert.equal(textoValor('barber_schedules', 'morning_start', '08:30:00'), '08:30')
  assert.equal(textoValor('businesses', 'logo_url', 'https://x/logo.png'), 'nova imagem')
  assert.equal(textoValor('blocked_slots', 'date', '2027-01-20'), '20/01/2027')
})

test('linha de alteração: antes e depois', () => {
  const [l] = linhasDaMudanca(base({ antes: { price: 45 }, depois: { price: 50 } }))
  assert.equal(l.campo, 'Preço')
  assert.ok(l.antes?.includes('45,00') && l.depois?.includes('50,00'))
  assert.equal(tituloDaMudanca(base({})), 'Alterou o serviço: Corte')
  assert.equal(tituloDaMudanca(base({ tabela: 'businesses', area: 'regras', alvo: null })), 'Alterou as regras de agendamento')
})

test('agrupa a mesma ação e junta os dias do horário', () => {
  const lista = [
    base({ id: 3, tabela: 'barber_schedules', area: 'horarios', alvo: 'Bruno · terça', grupo: 7 }),
    base({ id: 2, tabela: 'barber_schedules', area: 'horarios', alvo: 'Bruno · segunda', grupo: 7 }),
    base({ id: 1, quando: '2026-12-16T10:00:00Z', grupo: 5 }),
  ]
  const g = agruparHistorico(lista)
  assert.equal(g.length, 2)
  assert.equal(g[0].titulo, 'Alterou o horário: Bruno (segunda, terça)')
  assert.equal(g[1].mudancas.length, 1)
})

test('ausências apagadas uma a uma, em sequência, viram um cartão', () => {
  const lista = [0, 1, 2].map((i) => base({
    id: 10 - i, grupo: 100 - i, quando: `2026-12-17T14:00:0${i}Z`, tabela: 'blocked_slots', area: 'ausencias', acao: 'removeu',
    alvo: 'Lucas', antes: { date: `2027-01-2${i}`, all_day: true },
  }))
  const g = agruparHistorico(lista)
  assert.equal(g.length, 1)
  assert.equal(g[0].titulo, 'Apagou a ausência: Lucas · 3 dias')
})
