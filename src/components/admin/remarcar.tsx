'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { calculateAvailableSlots, formatDate, nowInSaoPaulo } from '@/lib/slots'
import { COLUNAS_AGENDAMENTO, type Appointment, type Barber, type BarberSchedule, type Service, type TimeSlot } from '@/lib/types'

const paraMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
const paraHora = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/**
 * Remarcar pela equipe: troca dia, horário e (se quiser) o profissional.
 * A equipe pode encaixar sem antecedência mínima e por cima de ausência (fica sinalizado).
 */
export function RemarcarModal({
  appointment,
  barbers,
  services,
  schedules,
  rotulo,
  onClose,
  onSaved,
}: {
  appointment: Appointment
  /** Só os profissionais cuja agenda a pessoa pode alterar */
  barbers: Barber[]
  services: Service[]
  schedules: BarberSchedule[]
  rotulo: string
  onClose: () => void
  onSaved: () => void
}) {
  const supabase = createClient()
  const hoje = formatDate(nowInSaoPaulo())
  const servicoAtual = services.find((s) => s.id === appointment.service_id) || appointment.service
  // Ao trocar de profissional, usa o mesmo serviço do catálogo feito por ele (com o preço e a duração dele)
  const servicoDe = (barberId: string) =>
    barberId === appointment.barber_id
      ? servicoAtual
      : services.find((s) => s.barber_id === barberId && s.catalogo_id === servicoAtual?.catalogo_id)
  // Com vários serviços, fica com o mesmo profissional (os serviços extras são dele) e a mesma duração total
  const comExtras = (appointment.extras?.length ?? 0) > 0
  const opcoes = barbers.filter((b) => b.id === appointment.barber_id || (!comExtras && servicoDe(b.id)))

  const [barberId, setBarberId] = useState(appointment.barber_id)
  const [data, setData] = useState(appointment.date < hoje ? hoje : appointment.date)
  const [slots, setSlots] = useState<(TimeSlot & { ausencia: boolean })[] | null>(null)
  const [escolhido, setEscolhido] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const servico = servicoDe(barberId)
  const duracao = comExtras || !servico
    ? paraMin(appointment.end_time) - paraMin(appointment.start_time)
    : servico.duration_minutes
  const intervalo = comExtras
    ? Math.max(0, ...[appointment.service_id, ...(appointment.extras ?? [])].map((id) => services.find((x) => x.id === id)?.intervalo_minutos ?? 0))
    : servico?.intervalo_minutos ?? 0

  useEffect(() => {
    let vivo = true
    ;(async () => {
      setSlots(null)
      setEscolhido(null)
      const dow = new Date(data + 'T12:00:00').getDay()
      const schedule = schedules.find((s) => s.barber_id === barberId && s.day_of_week === dow) || null
      const [apts, bloq] = await Promise.all([
        supabase.from('appointments').select(COLUNAS_AGENDAMENTO).eq('barber_id', barberId).eq('date', data).eq('status', 'active').is('presenca', null).neq('id', appointment.id),
        supabase.from('blocked_slots').select('*').eq('barber_id', barberId).eq('date', data),
      ])
      const ausencias = bloq.data || []
      const lista = calculateAvailableSlots(data, schedule, (apts.data || []) as Appointment[], [], duracao, true, 0, intervalo).map((s) => {
        const ini = paraMin(s.time)
        return { ...s, ausencia: ausencias.some((b) => ini < paraMin(b.end_time) && ini + duracao > paraMin(b.start_time)) }
      })
      // Horário que já passou hoje não serve
      const agora = nowInSaoPaulo()
      const minAgora = agora.getHours() * 60 + agora.getMinutes()
      if (vivo) setSlots(lista.map((s) => (data === hoje && paraMin(s.time) <= minAgora ? { ...s, available: false } : s)))
    })()
    return () => { vivo = false }
  }, [barberId, data]) // eslint-disable-line react-hooks/exhaustive-deps

  async function salvar() {
    if (!escolhido || !servico) return
    setSalvando(true)
    setErro(null)
    const { error } = await supabase
      .from('appointments')
      .update({ barber_id: barberId, service_id: servico.id, date: data, start_time: escolhido, end_time: paraHora(paraMin(escolhido) + duracao) })
      .eq('id', appointment.id)
    if (error) {
      setErro(error.code === '23P01' ? 'Esse horário acabou de ser ocupado. Escolha outro.' : 'Não foi possível remarcar. Tente de novo.')
      setSalvando(false)
      return
    }
    onSaved()
  }

  const livres = (slots || []).filter((s) => s.available)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" onClick={onClose}>
      <div className="absolute inset-0" style={{ backgroundColor: 'rgba(0,0,0,0.7)' }} />
      <div
        className="relative w-full max-w-md rounded-2xl p-6 max-h-[90vh] overflow-y-auto"
        style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-3xl mb-1 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
          Remarcar
        </h2>
        <p className="text-xs mb-5" style={{ color: 'var(--color-gray)' }}>
          {appointment.client?.name || appointment.client_name || 'Cliente'} · {appointment.servicos_descricao || servicoAtual?.name} · marcado para{' '}
          {new Date(appointment.date + 'T12:00:00').toLocaleDateString('pt-BR')} às {appointment.start_time.slice(0, 5)}
        </p>

        <div className="flex flex-col gap-3">
          {opcoes.length > 1 && (
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>{rotulo}</label>
              <select
                value={barberId}
                onChange={(e) => setBarberId(e.target.value)}
                className="w-full rounded-xl px-4 py-3 text-sm outline-none min-h-[48px]"
                style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
              >
                {opcoes.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Dia</label>
            <input
              type="date"
              value={data}
              min={hoje}
              onChange={(e) => e.target.value && setData(e.target.value)}
              className="w-full rounded-xl px-4 py-3 text-sm outline-none min-h-[48px]"
              style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
            />
          </div>

          <div>
            <p className="text-xs font-medium mb-2" style={{ color: 'var(--color-gray)' }}>Horário ({duracao} min)</p>
            {slots === null ? (
              <p className="text-sm py-3" style={{ color: 'var(--color-gray)' }}>Carregando horários...</p>
            ) : livres.length === 0 ? (
              <p className="text-sm py-3" style={{ color: 'var(--color-gray)' }}>Nenhum horário livre nesse dia.</p>
            ) : (
              <div className="grid grid-cols-4 gap-2">
                {livres.map((s) => (
                  <button
                    key={s.time}
                    onClick={() => setEscolhido(s.time)}
                    className="rounded-lg py-2 text-sm font-medium"
                    title={s.ausencia ? 'Cai numa ausência marcada' : undefined}
                    style={{
                      backgroundColor: escolhido === s.time ? 'var(--color-primary)' : 'var(--color-surface-2)',
                      color: escolhido === s.time ? 'var(--color-on-primary)' : 'var(--color-text)',
                      border: `1px ${s.ausencia ? 'dashed' : 'solid'} ${escolhido === s.time ? 'var(--color-primary)' : s.ausencia ? 'var(--color-error)' : 'var(--color-border)'}`,
                    }}
                  >
                    {s.time}
                  </button>
                ))}
              </div>
            )}
            {livres.some((s) => s.ausencia) && (
              <p className="text-[11px] mt-2" style={{ color: 'var(--color-gray)' }}>Borda tracejada: horário dentro de uma ausência marcada.</p>
            )}
          </div>
        </div>

        {erro && (
          <div className="mt-3 rounded-lg px-3 py-2 text-xs" style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)' }}>{erro}</div>
        )}

        <div className="flex gap-2 mt-5">
          <button onClick={onClose} className="flex-1 rounded-xl py-3 text-sm min-h-[48px]" style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
            Voltar
          </button>
          <button
            onClick={salvar}
            disabled={salvando || !escolhido}
            className="flex-1 rounded-xl py-3 text-sm font-semibold min-h-[48px] disabled:opacity-50"
            style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
          >
            {salvando ? 'Salvando...' : 'Confirmar'}
          </button>
        </div>
      </div>
    </div>
  )
}
