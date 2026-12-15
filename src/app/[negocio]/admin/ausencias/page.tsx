'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useBusiness } from '@/components/business-context'
import { formatDate, nowInSaoPaulo } from '@/lib/slots'
import type { Barber, BlockedSlot } from '@/lib/types'
import { AusenciaModal, useMeuPapel } from '@/components/admin/ausencia'

type MergedGroup = {
  ids: string[]
  dates: string[]
  block: BlockedSlot
  barberIds: string[]
}

function groupBlocks(slots: BlockedSlot[]): MergedGroup[] {
  type Group = MergedGroup
  const groups: Group[] = []
  const sorted = [...slots].sort((a, b) => a.date.localeCompare(b.date))

  for (const block of sorted) {
    const sameParams = (g: Group) =>
      g.block.all_day === block.all_day &&
      g.block.start_time === block.start_time &&
      g.block.end_time === block.end_time &&
      g.block.reason === block.reason &&
      g.block.barber_id === block.barber_id
    const existing = groups.find((g) => sameParams(g))
    if (existing) {
      existing.ids.push(block.id)
      existing.dates.push(block.date)
      existing.barberIds.push(block.barber_id)
    } else {
      groups.push({ ids: [block.id], dates: [block.date], block, barberIds: [block.barber_id] })
    }
  }

  const merged: MergedGroup[] = []
  for (const g of groups) {
    const ex = merged.find(
      (m) =>
        m.block.all_day === g.block.all_day &&
        m.block.start_time === g.block.start_time &&
        m.block.end_time === g.block.end_time &&
        m.block.reason === g.block.reason &&
        JSON.stringify([...m.dates].sort()) === JSON.stringify([...g.dates].sort())
    )
    if (ex) {
      ex.ids.push(...g.ids)
      ex.barberIds.push(...g.barberIds)
    } else {
      merged.push({ ...g })
    }
  }

  return merged
}

function BlockCard({
  group,
  barbers,
  mostrarQuem = true,
  onDelete,
}: {
  group: MergedGroup
  barbers: Barber[]
  mostrarQuem?: boolean
  onDelete: (ids: string[]) => void
}) {
  const isAll = group.barberIds.length >= barbers.length && barbers.length > 0
  const uniqueBarberIds = [...new Set(group.barberIds)]
  const barberLabel = isAll
    ? 'Todos'
    : uniqueBarberIds.map((bid) => barbers.find((b) => b.id === bid)?.name).filter(Boolean).join(', ')
  const sortedDates = [...group.dates].sort()
  const firstDate = new Date(sortedDates[0] + 'T12:00:00').toLocaleDateString('pt-BR')
  const lastDate = new Date(sortedDates[sortedDates.length - 1] + 'T12:00:00').toLocaleDateString('pt-BR')
  const dateLabel = sortedDates.length > 1 ? `${firstDate} a ${lastDate}` : firstDate

  return (
    <div
      className="rounded-xl p-3 flex items-center justify-between"
      style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
    >
      <div className="flex flex-col gap-0.5">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>
            {dateLabel}{' — '}
            {group.block.all_day
              ? 'Dia inteiro'
              : `${group.block.start_time.substring(0, 5)} às ${group.block.end_time.substring(0, 5)}`}
          </p>
          {mostrarQuem && (
          <span
            className="text-[10px] px-2 py-0.5 rounded-full font-medium"
            style={{ backgroundColor: 'color-mix(in srgb, var(--color-primary) 15%, transparent)', color: 'var(--color-accent)', border: '1px solid var(--color-primary)' }}
          >
            {barberLabel}
          </span>
          )}
        </div>
        {group.block.reason && (
          <p className="text-xs" style={{ color: 'var(--color-gray)' }}>{group.block.reason}</p>
        )}
      </div>
      <button
        onClick={() => onDelete(group.ids)}
        className="p-2 rounded-lg flex-shrink-0 ml-2"
        style={{ color: 'var(--color-error)', border: '1px solid var(--color-border)' }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="3 6 5 6 21 6"/>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
        </svg>
      </button>
    </div>
  )
}

function HistoricoModal({
  groups,
  barbers,
  mostrarQuem = true,
  onClose,
}: {
  groups: MergedGroup[]
  barbers: Barber[]
  mostrarQuem?: boolean
  onClose: () => void
}) {
  const PAGE_SIZE = 10
  const [page, setPage] = useState(0)
  const totalPages = Math.ceil(groups.length / PAGE_SIZE)
  const pageGroups = groups.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" onClick={onClose}>
      <div className="absolute inset-0" style={{ backgroundColor: 'rgba(0,0,0,0.7)' }} />
      <div
        className="relative w-full max-w-md rounded-2xl p-6 max-h-[85vh] flex flex-col"
        style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute top-4 right-4 p-1" style={{ color: 'var(--color-gray)' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 6L6 18M6 6l12 12"/>
          </svg>
        </button>

        <h2
          className="text-3xl mb-1 tracking-wide shrink-0"
          style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
        >
          Histórico de ausências
        </h2>
        <p className="text-xs mb-4 shrink-0" style={{ color: 'var(--color-gray)' }}>
          {groups.length} {groups.length === 1 ? 'registro' : 'registros'} encontrados
        </p>

        <div className="overflow-y-auto flex-1 flex flex-col gap-2 pr-1">
          {pageGroups.length === 0 ? (
            <div
              className="rounded-xl p-4 text-center text-xs"
              style={{ backgroundColor: 'var(--color-surface-3)', border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
            >
              Nenhuma ausência no histórico.
            </div>
          ) : (
            pageGroups.map((group) => {
              const isAll = group.barberIds.length >= barbers.length && barbers.length > 0
              const uniqueBarberIds = [...new Set(group.barberIds)]
              const barberLabel = isAll
                ? 'Todos'
                : uniqueBarberIds.map((bid) => barbers.find((b) => b.id === bid)?.name).filter(Boolean).join(', ')
              const sortedDates = [...group.dates].sort()
              const firstDate = new Date(sortedDates[0] + 'T12:00:00').toLocaleDateString('pt-BR')
              const lastDate = new Date(sortedDates[sortedDates.length - 1] + 'T12:00:00').toLocaleDateString('pt-BR')
              const dateLabel = sortedDates.length > 1 ? `${firstDate} a ${lastDate}` : firstDate

              return (
                <div
                  key={group.ids.join('-')}
                  className="rounded-xl p-3"
                  style={{ backgroundColor: 'var(--color-surface-3)', border: '1px solid var(--color-border)', opacity: 0.75 }}
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>
                      {dateLabel}{' — '}
                      {group.block.all_day
                        ? 'Dia inteiro'
                        : `${group.block.start_time.substring(0, 5)} às ${group.block.end_time.substring(0, 5)}`}
                    </p>
                    {mostrarQuem && (
                    <span
                      className="text-[10px] px-2 py-0.5 rounded-full font-medium"
                      style={{ backgroundColor: 'color-mix(in srgb, var(--color-primary) 10%, transparent)', color: 'var(--color-gray)', border: '1px solid var(--color-border)' }}
                    >
                      {barberLabel}
                    </span>
                    )}
                  </div>
                  {group.block.reason && (
                    <p className="text-xs mt-0.5" style={{ color: 'var(--color-gray)' }}>{group.block.reason}</p>
                  )}
                </div>
              )
            })
          )}
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-4 shrink-0">
            <button
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="px-4 py-2 rounded-xl text-sm disabled:opacity-40"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
            >
              ← Anterior
            </button>
            <span className="text-xs" style={{ color: 'var(--color-gray)' }}>
              {page + 1} / {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page === totalPages - 1}
              className="px-4 py-2 rounded-xl text-sm disabled:opacity-40"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
            >
              Próximo →
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * Ausências: folgas, férias, consultas, feriados. Nesses períodos o site não oferece horários.
 * O dono (e quem gerencia a agenda da equipe) vê e gerencia as de todos; os demais, só as próprias.
 */
export default function AusenciasPage() {
  const supabase = createClient()
  const business = useBusiness()
  const [barbers, setBarbers] = useState<Barber[]>([])
  const [blockedSlots, setBlockedSlots] = useState<BlockedSlot[]>([])
  const [loading, setLoading] = useState(true)
  const [showNewModal, setShowNewModal] = useState(false)
  const [showHistorico, setShowHistorico] = useState(false)
  const papel = useMeuPapel(business.id)
  // Quem não gerencia a agenda da equipe só enxerga e gerencia a si mesmo
  const gerencia = papel.acesso === 'gerenciar_equipe'
  const visiveis = gerencia ? barbers : barbers.filter((b) => b.id === papel.meuBarberId)
  const idsVisiveis = new Set(visiveis.map((b) => b.id))

  const fetchData = useCallback(async () => {
    setLoading(true)
    const barbersRes = await supabase
      .from('barbers').select('*').eq('business_id', business.id).eq('active', true).not('slug', 'is', null).order('name')
    const blockedRes = await supabase
      .from('blocked_slots').select('*').in('barber_id', ((barbersRes.data || []) as Barber[]).map((b) => b.id))
    setBarbers((barbersRes.data || []) as Barber[])
    setBlockedSlots((blockedRes.data || []) as BlockedSlot[])
    setLoading(false)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  async function deleteBlock(ids: string[]) {
    await Promise.all(ids.map((id) => supabase.from('blocked_slots').delete().eq('id', id)))
    fetchData()
  }

  const today = formatDate(nowInSaoPaulo())

  // Upcoming: date >= today, sorted ASC (closest first)
  const meus = blockedSlots.filter((b) => idsVisiveis.has(b.barber_id))
  const upcoming = meus.filter((b) => b.date >= today)
  const upcomingGroups = groupBlocks(upcoming).sort((a, b) => {
    const aMin = [...a.dates].sort()[0]
    const bMin = [...b.dates].sort()[0]
    return aMin.localeCompare(bMin)
  })

  // Past: date < today (D-1), sorted DESC (most recent first)
  const past = meus.filter((b) => b.date < today)
  const pastGroups = groupBlocks(past).sort((a, b) => {
    const aMax = [...a.dates].sort().reverse()[0]
    const bMax = [...b.dates].sort().reverse()[0]
    return bMax.localeCompare(aMax)
  })

  return (
    <div className="px-4 py-4 max-w-3xl mx-auto pb-28">
      <div className="flex items-center justify-between mb-6">
        <h1
          className="text-3xl tracking-wide"
          style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
        >
          Ausências
        </h1>
        <div className="flex items-center gap-2">
          {pastGroups.length > 0 && (
            <button
              onClick={() => setShowHistorico(true)}
              className="rounded-xl px-3 py-1.5 text-xs font-semibold"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
            >
              Histórico
            </button>
          )}
          {visiveis.length > 0 && (
          <button
            onClick={() => setShowNewModal(true)}
            className="rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1"
            style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            Nova
          </button>
          )}
        </div>
      </div>

      <p className="text-xs -mt-4 mb-5" style={{ color: 'var(--color-gray)' }}>
        Folgas, férias, consultas e feriados. Nesses períodos o site não oferece horários.
      </p>

      {loading || papel.carregando ? (
        <div className="flex items-center justify-center py-16">
          <span className="inline-block w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
        </div>
      ) : visiveis.length === 0 ? (
        <div
          className="rounded-xl p-6 text-center text-sm"
          style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
        >
          Seu acesso não está ligado a nenhum profissional. Peça ao dono do negócio para conferir o seu cadastro em Equipe.
        </div>
      ) : upcomingGroups.length === 0 ? (
        <div
          className="rounded-xl p-6 text-center text-sm"
          style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
        >
          Nenhuma ausência marcada.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {upcomingGroups.map((group) => (
            <BlockCard
              key={group.ids.join('-')}
              group={group}
              barbers={barbers}
              mostrarQuem={gerencia}
              onDelete={deleteBlock}
            />
          ))}
        </div>
      )}

      {showNewModal && (
        <AusenciaModal
          barbers={visiveis}
          permitirTodos={gerencia}
          rotulo={business.staff_label || 'Profissional'}
          onClose={() => setShowNewModal(false)}
          onSaved={() => { setShowNewModal(false); fetchData() }}
        />
      )}

      {showHistorico && (
        <HistoricoModal
          groups={pastGroups}
          barbers={barbers}
          mostrarQuem={gerencia}
          onClose={() => setShowHistorico(false)}
        />
      )}
    </div>
  )
}
