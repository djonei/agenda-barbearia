import { test } from 'node:test'
import assert from 'node:assert/strict'
import { candidatosDeDominio } from '../src/lib/dominio'

test('nomes de site sugeridos a partir da marca, do complemento e do ramo', () => {
  assert.deepEqual(candidatosDeDominio('Tatiane Nunes', 'Esmalteria', 'manicure'), [
    'tatianenunes',
    'tatianenunesesmalteria',
    'esmalteriatatianenunes',
    'tatianenunesnails',
    'nailstatianenunes',
    'tatianenunesbrusque',
  ])
})

test('complemento repetido ou com palavras miúdas não duplica o nome', () => {
  assert.deepEqual(candidatosDeDominio('Gonçalves', 'Barbearia', 'barbearia'), [
    'goncalves',
    'goncalvesbarbearia',
    'barbeariagoncalves',
    'goncalvesbrusque',
  ])
  assert.deepEqual(candidatosDeDominio('Emporium', 'da Beleza · Estética', 'estetica').slice(0, 3), [
    'emporium',
    'emporiumbeleza',
    'belezaemporium',
  ])
})

test('nomes longos demais ficam de fora', () => {
  const lista = candidatosDeDominio('Marcela Belladerme', 'Clínica de Estética', 'estetica')
  assert.ok(lista.every((n) => n.length <= 26))
  assert.equal(lista[0], 'marcelabelladerme')
})
