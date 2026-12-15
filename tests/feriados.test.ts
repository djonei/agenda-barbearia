import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pascoa, feriadosDoAno, feriadosEntre } from '../src/lib/feriados'

test('domingo de Páscoa de anos conhecidos', () => {
  const casos: Array<[number, number, number]> = [[2024, 3, 31], [2025, 4, 20], [2026, 4, 5], [2027, 3, 28], [2030, 4, 21], [2038, 4, 25]]
  for (const [ano, mes, dia] of casos) assert.deepEqual(pascoa(ano), { mes, dia }, String(ano))
})

test('feriados móveis de 2026', () => {
  const por = Object.fromEntries(feriadosDoAno(2026).map((f) => [f.nome, f.data]))
  assert.equal(por['Carnaval (terça)'], '2026-02-17')
  assert.equal(por['Sexta-feira Santa'], '2026-04-03')
  assert.equal(por['Corpus Christi'], '2026-06-04')
})

test('busca atravessa a virada do ano, em ordem', () => {
  assert.deepEqual(feriadosEntre('2026-12-15', '2027-01-05').map((f) => f.data), ['2026-12-25', '2027-01-01'])
  assert.equal(feriadosDoAno(2027).length, 13)
})
