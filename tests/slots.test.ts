// Horários oferecidos no site: expediente, antecedência, conflitos, ausências e intervalo.
// O relógio é fixado em terça, 15/12/2026, 09:00 em São Paulo (12:00 UTC).
import { test, mock, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { calculateAvailableSlots } from '../src/lib/slots'
import type { Appointment, BarberSchedule, BlockedSlot } from '../src/lib/types'

before(() => mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-15T12:00:00Z') }))
after(() => mock.timers.reset())

const HOJE = '2026-12-15'
const AMANHA = '2026-12-16'

const expediente: BarberSchedule = {
  id: 's', barber_id: 'b', day_of_week: 2, start_time: '09:00', end_time: '19:00', slot_duration_minutes: 30, active: true,
  morning_active: true, morning_start: '09:00', morning_end: '12:00',
  afternoon_active: true, afternoon_start: '13:30', afternoon_end: '19:00',
}

function ag(inicio: string, fim: string, extra: Partial<Appointment> = {}): Appointment {
  return {
    id: inicio, barber_id: 'b', client_id: null, client_name: 'X', client_phone: null, service_id: 'sv', date: AMANHA,
    start_time: inicio, end_time: fim, status: 'active', created_by: 'client', cancelled_by: null, created_at: '', ...extra,
  }
}

function bloqueio(inicio: string, fim: string, diaInteiro = false): BlockedSlot {
  return { id: inicio, barber_id: 'b', date: AMANHA, start_time: inicio, end_time: fim, reason: null, all_day: diaInteiro }
}

/** Horários livres, para comparar com listas curtas */
function livres(...args: Parameters<typeof calculateAvailableSlots>) {
  return calculateAvailableSlots(...args).filter((s) => s.available).map((s) => s.time)
}
function livre(hora: string, ...args: Parameters<typeof calculateAvailableSlots>) {
  return livres(...args).includes(hora)
}

test('dia sem expediente não oferece horários', () => {
  assert.deepEqual(calculateAvailableSlots(AMANHA, null, [], [], 30), [])
  assert.deepEqual(calculateAvailableSlots(AMANHA, { ...expediente, active: false }, [], [], 30), [])
})

test('respeita manhã, almoço e tarde', () => {
  const l = livres(AMANHA, expediente, [], [], 30)
  assert.equal(l[0], '09:00')
  assert.ok(l.includes('11:30'))
  assert.ok(!l.includes('12:00') && !l.includes('13:00'), 'almoço fechado')
  assert.ok(l.includes('13:30'))
  assert.equal(l[l.length - 1], '18:30')
})

test('o serviço precisa caber inteiro no período', () => {
  const l = livres(AMANHA, expediente, [], [], 60)
  assert.ok(l.includes('11:00') && !l.includes('11:30'))
  assert.ok(l.includes('18:00') && !l.includes('18:30'))
})

test('dia que já passou não tem horário livre', () => {
  assert.deepEqual(livres('2026-12-14', expediente, [], [], 30), [])
})

test('cliente: antecedência mínima de 1 hora hoje', () => {
  const l = livres(HOJE, expediente, [], [], 30)
  assert.ok(!l.includes('09:30'))
  assert.equal(l[0], '10:00')
})

test('equipe marca a qualquer hora, mesmo já passada', () => {
  assert.equal(livres(HOJE, expediente, [], [], 30, true)[0], '09:00')
})

test('antecedência que passa de um dia (28 horas)', () => {
  // agora 09:00 + 28 h = amanhã 13:00 → primeiro horário livre amanhã é 13:30
  const l = livres(AMANHA, expediente, [], [], 30, false, 28 * 60)
  assert.equal(l[0], '13:30')
})

test('antecedência de 3 dias fecha amanhã inteiro', () => {
  assert.deepEqual(livres(AMANHA, expediente, [], [], 30, false, 3 * 1440), [])
  assert.ok(livres('2026-12-18', expediente, [], [], 30, false, 3 * 1440).length > 0)
})

test('agendamento ativo ocupa o horário; cancelado e falta liberam', () => {
  assert.ok(!livre('10:00', AMANHA, expediente, [ag('10:00', '10:30')], [], 30))
  assert.ok(!livre('09:30', AMANHA, expediente, [ag('10:00', '10:30')], [], 60), 'serviço longo esbarra no próximo')
  assert.ok(livre('10:00', AMANHA, expediente, [ag('10:00', '10:30', { status: 'cancelled' })], [], 30))
  assert.ok(livre('10:00', AMANHA, expediente, [ag('10:00', '10:30', { presenca: 'faltou' })], [], 30))
})

test('ausência bloqueia o período e o dia inteiro', () => {
  const l = livres(AMANHA, expediente, [], [bloqueio('15:00', '16:00')], 30)
  assert.ok(!l.includes('15:00') && !l.includes('15:30'))
  assert.ok(l.includes('14:30') && l.includes('16:00'))
  assert.deepEqual(livres(AMANHA, expediente, [], [bloqueio('00:00', '23:59', true)], 30), [])
})

test('intervalo depois do atendimento', () => {
  // ocupado 10:00–10:30 com 15 min de intervalo (fim_ocupado 10:45)
  const ocupado = [ag('10:00', '10:30', { fim_ocupado: '10:45' })]
  assert.ok(!livre('10:30', AMANHA, expediente, ocupado, [], 30), 'dentro do intervalo do anterior')
  assert.ok(livre('11:00', AMANHA, expediente, ocupado, [], 30))
  // o novo serviço também tem 15 min de intervalo: 09:30 terminaria 10:15 e invadiria o das 10:00
  assert.ok(!livre('09:30', AMANHA, expediente, ocupado, [], 30, false, 60, 15))
  assert.ok(livre('09:00', AMANHA, expediente, ocupado, [], 30, false, 60, 15))
})
