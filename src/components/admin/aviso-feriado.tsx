'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { formatDate, nowInSaoPaulo } from '@/lib/slots'
import { feriadosEntre, type Feriado } from '@/lib/feriados'
import type { Barber, BarberSchedule } from '@/lib/types'

const DIAS_DE_ANTECEDENCIA = 21

interface Pendente {
  feriado: Feriado
  abertos: string[] // profissionais que trabalham nesse dia da semana e ainda não fecharam o dia
  marcados: number
}

function chaveDispensa(businessId: string, data: string) {
  return `feriado_abre_${businessId}_${data}`
}

function dataLonga(data: string) {
  return new Date(data + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' })
}

/**
 * Aviso do próximo feriado nacional (até 3 semanas): o dono decide fechar o dia para todos ou abrir normalmente.
 * Nada é fechado sozinho. Some quando todos que trabalham nesse dia já têm o dia bloqueado ou quando a pessoa escolhe abrir.
 */
export function AvisoFeriado({
  businessId,
  barbers,
  schedules,
  onVerDia,
  onFechado,
}: {
  businessId: string
  barbers: Barber[]
  schedules: BarberSchedule[]
  onVerDia: (data: string) => void
  onFechado: () => void
}) {
  const [supabase] = useState(() => createClient())
  const [pendente, setPendente] = useState<Pendente | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [versao, setVersao] = useState(0)

  useEffect(() => {
    if (barbers.length === 0) return
    let vivo = true
    ;(async () => {
      const hoje = nowInSaoPaulo()
      const limite = new Date(hoje)
      limite.setDate(limite.getDate() + DIAS_DE_ANTECEDENCIA)
      const feriados = feriadosEntre(formatDate(hoje), formatDate(limite))
      if (feriados.length === 0) { if (vivo) setPendente(null); return }

      const ids = barbers.map((b) => b.id)
      const { data: bloqueios } = await supabase
        .from('blocked_slots').select('barber_id, date')
        .in('barber_id', ids).eq('all_day', true)
        .gte('date', feriados[0].data).lte('date', feriados[feriados.length - 1].data)
      const fechados = new Set((bloqueios || []).map((b) => `${b.barber_id}|${b.date}`))

      for (const f of feriados) {
        try { if (localStorage.getItem(chaveDispensa(businessId, f.data))) continue } catch {}
        const diaSemana = new Date(f.data + 'T12:00:00').getDay()
        const abertos = ids.filter((id) =>
          schedules.some((s) => s.barber_id === id && s.day_of_week === diaSemana && s.active) && !fechados.has(`${id}|${f.data}`),
        )
        if (abertos.length === 0) continue
        const { count } = await supabase
          .from('appointments').select('id, barber:barbers!inner(business_id)', { count: 'exact', head: true })
          .eq('barber.business_id', businessId).eq('date', f.data).eq('status', 'active')
        if (vivo) setPendente({ feriado: f, abertos, marcados: count ?? 0 })
        return
      }
      if (vivo) setPendente(null)
    })()
    return () => { vivo = false }
  }, [barbers, schedules, businessId, supabase, versao])

  if (!pendente) return null
  const { feriado, abertos, marcados } = pendente

  function abrirNormal() {
    try { localStorage.setItem(chaveDispensa(businessId, feriado.data), '1') } catch {}
    setVersao((v) => v + 1)
  }

  async function fecharDia() {
    setOcupado(true)
    setErro(null)
    const linhas = abertos.map((id) => ({
      barber_id: id, date: feriado.data, all_day: true, start_time: '00:00', end_time: '23:59', reason: feriado.nome,
    }))
    const { error } = await supabase.from('blocked_slots').insert(linhas)
    setOcupado(false)
    if (error) { setErro('Não foi possível fechar o dia. Tente novamente.'); return }
    setVersao((v) => v + 1)
    onFechado()
  }

  const botao = 'rounded-lg px-3 py-1.5 text-xs font-semibold'
  return (
    <div
      className="mb-4 rounded-xl px-4 py-3 text-sm"
      style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
    >
      <div className="flex items-start gap-2">
        <span style={{ color: 'var(--color-accent)' }} className="mt-0.5"><CalendarioIcone /></span>
        <div className="flex-1 min-w-0">
          <p>
            <b>{feriado.nome}</b>{feriado.facultativo ? ' (ponto facultativo)' : ''}: {dataLonga(feriado.data)}. Vai abrir nesse dia?
          </p>
          <p className="text-xs mt-1" style={{ color: 'var(--color-gray)' }}>
            Hoje o site ainda oferece horários nesse dia.
            {marcados > 0 && (
              <> Já {marcados === 1 ? 'há 1 horário marcado' : `há ${marcados} horários marcados`}: fechar o dia não cancela {marcados === 1 ? 'esse horário' : 'esses horários'}, é preciso remarcar.</>
            )}
          </p>
          {erro && <p className="text-xs mt-1" style={{ color: 'var(--color-error)' }}>{erro}</p>}
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <button
              onClick={fecharDia}
              disabled={ocupado}
              className={botao}
              style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)', opacity: ocupado ? 0.6 : 1 }}
            >
              {ocupado ? 'Fechando…' : abertos.length < barbers.length ? 'Fechar o dia para quem atende' : 'Fechar o dia para todos'}
            </button>
            <button onClick={abrirNormal} className={botao} style={{ border: '1px solid var(--color-border)', color: 'var(--color-text)' }}>
              Vamos abrir
            </button>
            {marcados > 0 && (
              <button onClick={() => onVerDia(feriado.data)} className="text-xs underline" style={{ color: 'var(--color-gray)' }}>
                Ver o dia
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

function CalendarioIcone() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" />
    </svg>
  )
}
