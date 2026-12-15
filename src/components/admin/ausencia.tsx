'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { getMembershipFor, type AcessoAgenda } from '@/lib/staff'
import { formatDate } from '@/lib/slots'
import type { Barber } from '@/lib/types'

/** Papel de quem está logado no negócio: o dono gerencia todos; os demais, só a si mesmos. */
export function useMeuPapel(businessId: string) {
  const [estado, setEstado] = useState<{ carregando: boolean; dono: boolean; meuBarberId: string | null; acesso: AcessoAgenda }>({
    carregando: true,
    dono: false,
    meuBarberId: null,
    acesso: 'propria',
  })
  useEffect(() => {
    let vivo = true
    ;(async () => {
      const m = await getMembershipFor(createClient(), businessId)
      const dono = m?.role === 'owner'
      if (vivo) setEstado({ carregando: false, dono, meuBarberId: m?.barber_id ?? null, acesso: dono ? 'gerenciar_equipe' : m?.agenda_access ?? 'propria' })
    })()
    return () => { vivo = false }
  }, [businessId])
  // Agendamentos e ausências: o próprio, ou de todos quando gerencia a equipe (o banco confere a mesma regra)
  const podeGerenciar = (barberId: string) => estado.acesso === 'gerenciar_equipe' || barberId === estado.meuBarberId
  return { ...estado, podeGerenciar, veEquipe: estado.acesso !== 'propria' }
}

function somarMinutos(time: string, mins: number): string {
  const [h, m] = time.split(':').map(Number)
  const total = h * 60 + m + mins
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

function datasEntre(inicio: string, fim: string): string[] {
  const datas: string[] = []
  const cur = new Date(inicio + 'T12:00:00')
  const ultimo = new Date(fim + 'T12:00:00')
  while (cur <= ultimo) {
    datas.push(formatDate(cur))
    cur.setDate(cur.getDate() + 1)
  }
  return datas
}

const campoStyle = { backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }

/**
 * Formulário de nova ausência (folga, férias, consulta, feriado).
 * `barbers` são as pessoas que quem está logado pode escolher: o dono vê todos e a opção "Todos";
 * quem não é dono recebe só a si mesmo, e o campo de escolha não aparece.
 */
export function AusenciaModal({
  barbers,
  permitirTodos,
  rotulo,
  defaultBarberId,
  defaultDate,
  defaultStartTime,
  onClose,
  onSaved,
}: {
  barbers: Barber[]
  permitirTodos: boolean
  rotulo: string
  defaultBarberId?: string | null
  defaultDate?: string
  defaultStartTime?: string
  onClose: () => void
  onSaved: () => void
}) {
  const [supabase] = useState(() => createClient())
  const inicial = defaultBarberId && barbers.some((b) => b.id === defaultBarberId) ? defaultBarberId : (barbers[0]?.id ?? '')
  const [selecionado, setSelecionado] = useState<string>(inicial)
  const [dateStart, setDateStart] = useState(defaultDate ?? '')
  const [dateEnd, setDateEnd] = useState('')
  const [allDay, setAllDay] = useState(false)
  const [startTime, setStartTime] = useState(defaultStartTime ?? '12:00')
  const [endTime, setEndTime] = useState(defaultStartTime ? somarMinutos(defaultStartTime, 30) : '13:00')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const escolher = barbers.length > 1 || permitirTodos

  async function salvar() {
    if (!dateStart || !selecionado) return
    if (!allDay && endTime <= startTime) { setError('O fim precisa ser depois do início.'); return }
    setSaving(true)
    setError(null)
    const ids = selecionado === 'all' ? barbers.map((b) => b.id) : [selecionado]
    const datas = dateEnd && dateEnd >= dateStart ? datasEntre(dateStart, dateEnd) : [dateStart]
    const linhas = ids.flatMap((bid) =>
      datas.map((d) => ({
        barber_id: bid,
        date: d,
        all_day: allDay,
        start_time: allDay ? '00:00' : startTime,
        end_time: allDay ? '23:59' : endTime,
        reason: reason.trim() || null,
      })),
    )
    const { error: dbError } = await supabase.from('blocked_slots').insert(linhas)
    if (dbError) { setError('Não foi possível salvar a ausência. Tente novamente.'); setSaving(false); return }
    onSaved()
  }

  const chip = (ativo: boolean) => ({
    backgroundColor: ativo ? 'var(--color-primary)' : 'transparent',
    color: ativo ? 'var(--color-on-primary)' : 'var(--color-gray)',
    border: `1px solid ${ativo ? 'var(--color-primary)' : 'var(--color-border)'}`,
  })

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" onClick={onClose}>
      <div className="absolute inset-0" style={{ backgroundColor: 'rgba(0,0,0,0.7)' }} />
      <div
        className="relative w-full max-w-md rounded-2xl p-6 max-h-[90vh] overflow-y-auto"
        style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} aria-label="Fechar" className="absolute top-4 right-4 p-1" style={{ color: 'var(--color-gray)' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>

        <h2 className="text-3xl mb-1 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
          Nova ausência
        </h2>
        <p className="text-xs mb-5" style={{ color: 'var(--color-gray)' }}>
          {escolher ? 'Nesse período o site não oferece horários.' : `Para ${barbers[0]?.name ?? 'você'}. Nesse período o site não oferece os seus horários.`}
        </p>

        <div className="flex flex-col gap-3">
          {escolher && (
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>{rotulo}</label>
              <div className="flex flex-wrap gap-2">
                {barbers.map((b) => (
                  <button key={b.id} type="button" onClick={() => setSelecionado(b.id)} className="px-3 py-2 rounded-xl text-xs font-semibold min-h-[40px]" style={chip(selecionado === b.id)}>
                    {b.name}
                  </button>
                ))}
                {permitirTodos && barbers.length > 1 && (
                  <button type="button" onClick={() => setSelecionado('all')} className="px-3 py-2 rounded-xl text-xs font-semibold min-h-[40px]" style={chip(selecionado === 'all')}>
                    Todos
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Data inicial</label>
              <input type="date" value={dateStart} onChange={(e) => setDateStart(e.target.value)} className="w-full rounded-xl px-4 py-3 text-sm outline-none min-h-[48px]" style={campoStyle} />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>
                Data final <span style={{ fontWeight: 400 }}>(opcional)</span>
              </label>
              <input type="date" value={dateEnd} min={dateStart} onChange={(e) => setDateEnd(e.target.value)} className="w-full rounded-xl px-4 py-3 text-sm outline-none min-h-[48px]" style={campoStyle} />
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="w-4 h-4" />
            <span className="text-sm" style={{ color: 'var(--color-text)' }}>Dia inteiro</span>
          </label>

          {!allDay && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Início</label>
                <input type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} className="w-full rounded-xl px-4 py-3 text-sm outline-none min-h-[48px]" style={campoStyle} />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Fim</label>
                <input type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} className="w-full rounded-xl px-4 py-3 text-sm outline-none min-h-[48px]" style={campoStyle} />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Motivo (opcional)</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ex.: folga, férias, consulta, feriado" className="w-full rounded-xl px-4 py-3 text-sm outline-none min-h-[48px]" style={campoStyle} />
          </div>
        </div>

        {error && (
          <div className="mt-3 rounded-lg px-3 py-2 text-xs" style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)' }}>{error}</div>
        )}

        <div className="flex gap-2 mt-5">
          <button onClick={onClose} className="flex-1 rounded-xl py-3 text-sm min-h-[48px]" style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
            Cancelar
          </button>
          <button onClick={salvar} disabled={saving || !dateStart || !selecionado} className="flex-1 rounded-xl py-3 text-sm font-semibold min-h-[48px] disabled:opacity-50" style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}>
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </div>
    </div>
  )
}
