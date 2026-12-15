import { test } from 'node:test'
import assert from 'node:assert/strict'
import { conflitoDoHorario } from '../src/lib/conflito-horario'

const igor = [{ start_time: '16:30:00', end_time: '17:00:00' }]

test('cabe na agenda: sem aviso', () => {
  assert.equal(conflitoDoHorario('16:00', 30, 0, igor, false), null)
  assert.equal(conflitoDoHorario('17:00', 60, 0, igor, true), null)
})

test('início dentro de um agendamento: horário ocupado', () => {
  assert.equal(conflitoDoHorario('16:30', 30, 0, igor, false), 'Esse horário já está ocupado. Escolha outro horário.')
  assert.equal(conflitoDoHorario('16:45', 30, 0, igor, true), 'Esse horário já está ocupado. Escolha outro horário.')
})

test('vários serviços passam do próximo agendamento', () => {
  assert.equal(
    conflitoDoHorario('16:00', 60, 0, igor, true),
    'Os serviços escolhidos levam 60 min e iriam até as 17:00, mas às 16:30 já tem outro agendamento. Escolha outro horário ou tire um serviço.',
  )
})

test('um serviço passa do próximo agendamento', () => {
  assert.equal(
    conflitoDoHorario('15:30', 90, 0, igor, false),
    'O serviço leva 90 min e iria até as 17:00, mas às 16:30 já tem outro agendamento. Escolha outro horário.',
  )
})

test('o intervalo entra na conta e na mensagem', () => {
  assert.equal(
    conflitoDoHorario('16:00', 30, 10, igor, false),
    'O serviço leva 30 min, mais 10 min de intervalo, e iria até as 16:40, mas às 16:30 já tem outro agendamento. Escolha outro horário.',
  )
})

test('cita o primeiro agendamento que atrapalha', () => {
  const dois = [{ start_time: '17:00:00', end_time: '17:30:00' }, { start_time: '16:30:00', end_time: '17:00:00' }]
  assert.match(conflitoDoHorario('16:00', 90, 0, dois, true) ?? '', /às 16:30 já tem/)
})
