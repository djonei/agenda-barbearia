/** Datas e horários sempre no fuso de Brasília. */

const FUSO = 'America/Sao_Paulo'

function partes(d = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short', hour12: false,
  })
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]))
  return { data: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) % 24, minuto: Number(p.minute), dia: p.weekday }
}

export const hoje = () => partes().data

export function somarDias(iso, dias) {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

/** Início do dia de hoje em Brasília, como instante (para consultas). */
export const inicioDeHoje = () => new Date(`${hoje()}T00:00:00-03:00`).toISOString()

/** Primeiras mensagens e acompanhamentos: seg a sex 9h–18h, sáb 9h–12h. */
export function horarioComercial() {
  const { hora, dia } = partes()
  if (dia === 'Sun') return false
  if (dia === 'Sat') return hora >= 9 && hora < 12
  return hora >= 9 && hora < 18
}

/** Respostas a quem escreveu: todos os dias, 8h–21h. */
export function horarioDeResposta() {
  const { hora } = partes()
  return hora >= 8 && hora < 21
}

export function agoraTexto() {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, dateStyle: 'full', timeStyle: 'short' }).format(new Date())
}

export function quando(ts) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(ts))
}

export const log = (...a) => console.log(`[${new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, timeStyle: 'medium' }).format(new Date())}]`, ...a)

export const esperar = (ms) => new Promise((r) => setTimeout(r, ms))
