import { test } from 'node:test'
import assert from 'node:assert/strict'
import { naColuna, type Coluna, type Prospect } from '../src/lib/prospeccao'

// Kanban da Prospecção (computador): em que colunas cada cartão aparece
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
const COLUNAS: Coluna[] = ['todos', 'suavez', 'sem_whatsapp', 'ver_depois', 'robo', 'preparo', 'abriram', 'encerrados', 'cliente', 'perdido', 'excluidos']
const colunas = (x: Prospect, abriu = false) => COLUNAS.filter((c) => naColuna(x, c, abriu))

test('pronto para demo: Sua vez e Todos', () => assert.deepEqual(colunas(p({})), ['todos', 'suavez']))

test('Ver depois sai de Sua vez e fica na coluna dele', () =>
  assert.deepEqual(colunas(p({ ver_depois_em: '2026-12-17T19:00:00Z' })), ['todos', 'ver_depois']))

test('sem WhatsApp sai de Sua vez e fica na coluna dele', () =>
  assert.deepEqual(colunas(p({ whatsapp_conferido: 'nao_tem' })), ['todos', 'sem_whatsapp']))

test('com o robô', () =>
  assert.deepEqual(colunas(p({ status: 'demo_criada', demo_slug: 'x', robo_pausado: false })), ['todos', 'robo']))

test('sem ficha: Fichas em preparo', () => assert.deepEqual(colunas(p({ ficha_pronta: null })), ['todos', 'preparo']))

test('cliente e perdido: Encerrados e a coluna da fase', () => {
  assert.deepEqual(colunas(p({ status: 'cliente', demo_slug: 'x' })), ['todos', 'encerrados', 'cliente'])
  assert.deepEqual(colunas(p({ status: 'perdido' })), ['todos', 'encerrados', 'perdido'])
})

test('excluído: só em Excluídos', () =>
  assert.deepEqual(colunas(p({ excluido_em: '2026-12-16T11:00:00Z', status: 'perdido' })), ['excluidos']))

test('abriu a demo: Abriram a demo e a coluna de origem, só em andamento', () => {
  assert.deepEqual(colunas(p({ status: 'demo_criada', demo_slug: 'x', robo_pausado: false }), true), ['todos', 'robo', 'abriram'])
  assert.deepEqual(colunas(p({ status: 'cliente', demo_slug: 'x' }), true), ['todos', 'encerrados', 'cliente'])
  assert.deepEqual(colunas(p({ status: 'demo_criada', demo_slug: 'x', excluido_em: '2026-12-16T11:00:00Z' }), true), ['excluidos'])
})
