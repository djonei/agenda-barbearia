/** Link do cliente para o próprio horário e eventos de calendário (Google e arquivo .ics). */

export interface MeuHorario {
  negocio: string
  negocio_nome: string
  profissional: { id: string; nome: string; slug: string | null }
  servico: { id: string; nome: string; duracao: number; preco: number; intervalo?: number } | null
  data: string // AAAA-MM-DD
  inicio: string // HH:MM:SS
  fim: string
  status: 'active' | 'cancelled'
  cancelado_por: 'client' | 'barber' | null
  cliente: string | null
  pode_alterar: boolean
  /** Regras do negócio (até quantas horas antes dá para mudar; antecedência e janela para remarcar) */
  cancelar_ate_horas?: number
  antecedencia_minutos?: number
  janela_dias?: number
}

/** "Falta menos de 1 hora", "Faltam menos de 24 horas" ou, sem prazo, "O horário já começou" */
export function prazoTexto(horas: number): string {
  if (horas <= 0) return 'O horário já começou'
  return horas === 1 ? 'Falta menos de 1 hora' : `Faltam menos de ${horas} horas`
}

/** Erros que o banco devolve ao remarcar ou cancelar pelo link */
export function mensagemErroLink(msg: string | undefined, negocio: string): string {
  if (/nao_pode_alterar/.test(msg ?? '')) return `Não dá mais para alterar por aqui (passou do prazo para mudanças ou o horário já foi cancelado). Fale com a ${negocio}.`
  if (/horario_ocupado|23P01/.test(msg ?? '')) return 'Esse horário acabou de ser ocupado. Escolha outro.'
  if (/horario_invalido|servico_invalido/.test(msg ?? '')) return 'Esse horário não está mais disponível. Escolha outro.'
  return 'Não foi possível concluir. Tente de novo.'
}

// Horário de Brasília é UTC-3 o ano todo (sem horário de verão desde 2019)
function emUtc(data: string, hora: string): string {
  const [a, m, d] = data.split('-').map(Number)
  const [h, mi] = hora.split(':').map(Number)
  const t = new Date(Date.UTC(a, m - 1, d, h + 3, mi))
  return t.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

function tituloEvento(h: MeuHorario) {
  return `${h.servico?.nome ?? 'Horário'} · ${h.negocio_nome}`
}

function descricaoEvento(h: MeuHorario, link: string) {
  return `Com ${h.profissional.nome}.\nPara ver, remarcar ou cancelar: ${link}`
}

export function linkGoogleAgenda(h: MeuHorario, link: string, local?: string | null): string {
  const p = new URLSearchParams({
    action: 'TEMPLATE',
    text: tituloEvento(h),
    dates: `${emUtc(h.data, h.inicio)}/${emUtc(h.data, h.fim)}`,
    details: descricaoEvento(h, link),
  })
  if (local) p.set('location', local)
  return `https://calendar.google.com/calendar/render?${p.toString()}`
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')

/** Evento com lembrete 2 horas antes (Apple, Outlook e Google importam) */
export function arquivoIcs(h: MeuHorario, token: string, link: string, local?: string | null): string {
  const agora = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const linhas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//meunegocio.vip//agenda//PT-BR',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${token}@meunegocio.vip`,
    `DTSTAMP:${agora}`,
    `DTSTART:${emUtc(h.data, h.inicio)}`,
    `DTEND:${emUtc(h.data, h.fim)}`,
    `SUMMARY:${esc(tituloEvento(h))}`,
    `DESCRIPTION:${esc(descricaoEvento(h, link))}`,
    `URL:${link}`,
    ...(local ? [`LOCATION:${esc(local)}`] : []),
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${esc(tituloEvento(h))}`,
    'TRIGGER:-PT2H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return linhas.join('\r\n') + '\r\n'
}
