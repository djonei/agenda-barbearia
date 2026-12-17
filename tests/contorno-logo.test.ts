import { test } from 'node:test'
import assert from 'node:assert/strict'
import { precisaContorno, fundoDoTema } from '../src/lib/contorno-logo'
import { corDeDestaque } from '../src/lib/business'

/** RGBA de n pixels de uma cor (alfa 255) e m transparentes. */
function pixels(cor: [number, number, number], n: number, transparentes = 0, outra?: { cor: [number, number, number]; n: number }) {
  const v: number[] = []
  for (let i = 0; i < n; i++) v.push(...cor, 255)
  if (outra) for (let i = 0; i < outra.n; i++) v.push(...outra.cor, 255)
  for (let i = 0; i < transparentes; i++) v.push(0, 0, 0, 0)
  return v
}

const BRANCO: [number, number, number] = [245, 241, 234]
const GRAFITE: [number, number, number] = [40, 40, 40]
const DOURADO: [number, number, number] = [184, 134, 47]

test('logo clara: some no fundo claro, fica bem no escuro', () => {
  assert.equal(precisaContorno(pixels(BRANCO, 50, 200, { cor: DOURADO, n: 50 }), fundoDoTema('light')), true)
  assert.equal(precisaContorno(pixels(BRANCO, 50, 200, { cor: DOURADO, n: 50 }), fundoDoTema('dark')), false)
})

test('logo escura: some no fundo escuro, fica bem no claro', () => {
  assert.equal(precisaContorno(pixels(GRAFITE, 60, 100, { cor: DOURADO, n: 40 }), fundoDoTema('dark')), true)
  assert.equal(precisaContorno(pixels(GRAFITE, 60, 100, { cor: DOURADO, n: 40 }), fundoDoTema('light')), false)
})

test('pouco detalhe que some não pede contorno; imagem vazia também não', () => {
  assert.equal(precisaContorno(pixels(DOURADO, 95, 0, { cor: BRANCO, n: 5 }), fundoDoTema('light')), false)
  assert.equal(precisaContorno(pixels(BRANCO, 0, 50), fundoDoTema('light')), false)
})

test('cor de destaque: igual sem troca de tema, legível depois da troca', () => {
  const b = { theme: 'light' as const, accent_color: '#e8c4bb' }
  assert.equal(corDeDestaque({ ...b, tema_das_cores: null }), '#e8c4bb')
  assert.equal(corDeDestaque({ ...b, tema_das_cores: 'light' }), '#e8c4bb')
  assert.notEqual(corDeDestaque({ ...b, tema_das_cores: 'dark' }), '#e8c4bb')
  assert.equal(corDeDestaque({ theme: 'dark', accent_color: '#e0b252', tema_das_cores: 'light' }), '#e0b252')
})
