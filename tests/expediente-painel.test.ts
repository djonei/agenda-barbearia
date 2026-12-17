import { test } from 'node:test'
import assert from 'node:assert/strict'
import { alertaDeExpediente } from '../src/lib/conflito-horario'

// Lucas na quinta: 09:00–12:00 e 13:30–19:00
const lucas = {
  active: true, start_time: '09:00:00', end_time: '19:00:00',
  morning_active: true, morning_start: '09:00:00', morning_end: '12:00:00',
  afternoon_active: true, afternoon_start: '13:30:00', afternoon_end: '19:00:00',
}

test('cabe no turno: sem alerta', () => {
  assert.equal(alertaDeExpediente('17:00', 60, lucas, [], 'Lucas', false), null)
  assert.equal(alertaDeExpediente('18:30', 30, lucas, [], 'Lucas', false), null)
})

test('passa do fim do expediente (caso da Suzi, 18:30 com 90 min)', () => {
  assert.equal(
    alertaDeExpediente('18:30', 90, lucas, [], 'Lucas', true),
    'Não cabe no horário de Lucas: com esses serviços, termina às 20:00 e o expediente vai até as 19:00.',
  )
})

test('atravessa o almoço', () => {
  assert.equal(
    alertaDeExpediente('11:30', 60, lucas, [], 'Lucas', false),
    'Não cabe no horário de Lucas: com esse serviço, termina às 12:30 e o expediente vai até as 12:00.',
  )
})

test('começa fora do expediente ou em dia sem atendimento', () => {
  assert.equal(
    alertaDeExpediente('12:30', 30, lucas, [], 'Lucas', false),
    'Fora do horário de Lucas: neste dia, atende das 09:00 às 12:00 e das 13:30 às 19:00.',
  )
  assert.equal(alertaDeExpediente('10:00', 30, null, [], 'Lucas', false), 'Fora do horário de Lucas: não atende neste dia.')
  assert.equal(alertaDeExpediente('10:00', 30, { ...lucas, active: false }, [], 'Lucas', false), 'Fora do horário de Lucas: não atende neste dia.')
})

test('dia sem turnos usa o horário inteiro', () => {
  const corrido = { ...lucas, morning_active: false, afternoon_active: false }
  assert.equal(alertaDeExpediente('12:30', 30, corrido, [], 'Lucas', false), null)
})

test('ausência no horário', () => {
  const aus = [{ start_time: '15:00:00', end_time: '16:00:00', all_day: false }]
  assert.equal(alertaDeExpediente('15:30', 30, lucas, aus, 'Lucas', false), 'Lucas tem uma ausência nesse horário.')
  assert.equal(alertaDeExpediente('16:00', 30, lucas, aus, 'Lucas', false), null)
  assert.equal(alertaDeExpediente('10:00', 30, lucas, [{ start_time: '00:00', end_time: '00:00', all_day: true }], 'Lucas', false), 'Lucas tem uma ausência nesse horário.')
})
