'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useBusiness } from '@/components/business-context'
import { formatDate, nowInSaoPaulo } from '@/lib/slots'
import type { Barber, BlockedSlot } from '@/lib/types'
import { AusenciaModal, useMeuPapel } from '@/components/admin/ausencia'
import { AtalhoAjuda } from '@/components/admin/atalho-ajuda'
import { AtalhoHistorico } from '@/components/admin/atalho-historico'

type MergedGroup = {
  ids: string[]
  dates: string[]
  block: BlockedSlot
  barberIds: string[]
}

/**
 * Junta as ausências para exibir: dias seguidos do mesmo profissional, com o mesmo horário e motivo, viram um período;
 * períodos iguais de várias pessoas viram um só card (ex.: feriado fechado para todos).
 */
function groupBlocks(slots: BlockedSlot[]): MergedGroup[] {
  const mesmo = (a: BlockedSlot, b: BlockedSlot) =>
    a.all_day === b.all_day && a.start_time === b.start_time && a.end_time === b.end_time && (a.reason || '') === (b.reason || '')
  const ordenadas = [...slots].sort((a, b) => a.barber_id.localeCompare(b.barber_id) || a.date.localeCompare(b.date))
  const periodos: MergedGroup[] = []
  for (const b of ordenadas) {
    const ult = periodos[periodos.length - 1]
    const seguinte = ult && ult.barberIds[0] === b.barber_id && mesmo(ult.block, b) &&
      (ult.dates[ult.dates.length - 1] === b.date || somarDias(ult.dates[ult.dates.length - 1], 1) === b.date)
    if (seguinte) {
      ult.ids.push(b.id)
      if (!ult.dates.includes(b.date)) ult.dates.push(b.date)
    } else {
      periodos.push({ ids: [b.id], dates: [b.date], block: b, barberIds: [b.barber_id] })
    }
  }
  const juntos: MergedGroup[] = []
  for (const p of periodos) {
    const igual = juntos.find((m) => mesmo(m.block, p.block) && m.dates.join() === p.dates.join())
    if (igual) {
      igual.ids.push(...p.ids)
      igual.barberIds.push(...p.barberIds)
    } else {
      juntos.push({ ...p, ids: [...p.ids], dates: [...p.dates], barberIds: [...p.barberIds] })
    }
  }
  return juntos
}

function BlockCard({
  group,
  barbers,
  mostrarQuem = true,
  passada = false,
  onDelete,
}: {
  group: MergedGroup
  barbers: Barber[]
  mostrarQuem?: boolean
  passada?: boolean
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
      style={{ backgroundColor: passada ? 'var(--color-surface-3)' : 'var(--color-surface)', border: '1px solid var(--color-border)', opacity: passada ? 0.8 : 1 }}
    >
      <div className="flex flex-col gap-0.5 min-w-0">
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
      {!passada && (
      <button
        onClick={() => { if (confirm('Apagar esta ausência? Os horários voltam a aparecer no site.')) onDelete(group.ids) }}
        aria-label="Apagar ausência"
        className="p-2 rounded-lg flex-shrink-0 ml-2"
        style={{ color: 'var(--color-error)', border: '1px solid var(--color-border)' }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <polyline points="3 6 5 6 21 6"/>
          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
        </svg>
      </button>
      )}
    </div>
  )
}

type Periodo = 'proximas' | 'passadas' | 'outro'

function somarDias(data: string, dias: number): string {
  const d = new Date(data + 'T12:00:00')
  d.setDate(d.getDate() + dias)
  return formatDate(d)
}

const chipStyle = (ativo: boolean) => ({
  backgroundColor: ativo ? 'var(--color-primary)' : 'transparent',
  color: ativo ? 'var(--color-on-primary)' : 'var(--color-gray)',
  border: `1px solid ${ativo ? 'var(--color-primary)' : 'var(--color-border)'}`,
})
const campoStyle = { backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }
const POR_PAGINA = 30

/**
 * Ausências: folgas, férias, consultas, feriados. Nesses períodos o site não oferece horários.
 * O dono (e quem gerencia a agenda da equipe) vê e gerencia as de todos; os demais, só as próprias.
 * Filtros: período (próximas, passadas nos últimos 12 meses ou um intervalo), profissional e motivo.
 */
export default function AusenciasPage() {
  const supabase = createClient()
  const business = useBusiness()
  const hoje = formatDate(nowInSaoPaulo())
  const [barbers, setBarbers] = useState<Barber[]>([])
  const [blockedSlots, setBlockedSlots] = useState<BlockedSlot[]>([])
  const [loading, setLoading] = useState(true)
  const [showNewModal, setShowNewModal] = useState(false)
  const [periodo, setPeriodo] = useState<Periodo>('proximas')
  const [de, setDe] = useState(() => hoje.slice(0, 8) + '01')
  const [ate, setAte] = useState(hoje)
  const [quem, setQuem] = useState<string>('todos')
  const [busca, setBusca] = useState('')
  const [limite, setLimite] = useState(POR_PAGINA)
  const papel = useMeuPapel(business.id)
  // Quem não gerencia a agenda da equipe só enxerga e gerencia a si mesmo
  const gerencia = papel.acesso === 'gerenciar_equipe'
  const visiveis = gerencia ? barbers : barbers.filter((b) => b.id === papel.meuBarberId)

  // Intervalo de datas buscado no banco conforme o período escolhido
  const intervalo = periodo === 'proximas'
    ? { de: hoje, ate: null as string | null }
    : periodo === 'passadas'
      ? { de: somarDias(hoje, -365), ate: somarDias(hoje, -1) }
      : { de: de <= ate ? de : ate, ate: de <= ate ? ate : de }

  const fetchData = useCallback(async () => {
    setLoading(true)
    const barbersRes = await supabase
      .from('barbers').select('*').eq('business_id', business.id).eq('active', true).not('slug', 'is', null).order('name')
    const ids = ((barbersRes.data || []) as Barber[]).map((b) => b.id)
    let q = supabase.from('blocked_slots').select('*').in('barber_id', ids).gte('date', intervalo.de)
    if (intervalo.ate) q = q.lte('date', intervalo.ate)
    const blockedRes = await q.order('date').limit(5000)
    setBarbers((barbersRes.data || []) as Barber[])
    setBlockedSlots((blockedRes.data || []) as BlockedSlot[])
    setLoading(false)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intervalo.de, intervalo.ate])

  useEffect(() => { fetchData() }, [fetchData])
  useEffect(() => { setLimite(POR_PAGINA) }, [periodo, de, ate, quem, busca]) // eslint-disable-line react-hooks/set-state-in-effect

  async function deleteBlock(ids: string[]) {
    await Promise.all(ids.map((id) => supabase.from('blocked_slots').delete().eq('id', id)))
    fetchData()
  }

  const idsVisiveis = new Set(visiveis.map((b) => b.id))
  const termo = busca.trim().toLowerCase()
  const doPeriodo = blockedSlots.filter((b) => idsVisiveis.has(b.barber_id))
  const filtradas = doPeriodo.filter((b) =>
    (quem === 'todos' || b.barber_id === quem) && (!termo || (b.reason || '').toLowerCase().includes(termo)))

  // Contagem por profissional (dias distintos com ausência), respeitando o motivo buscado
  const diasPor = new Map<string, Set<string>>()
  for (const b of doPeriodo) {
    if (termo && !(b.reason || '').toLowerCase().includes(termo)) continue
    diasPor.set(b.barber_id, (diasPor.get(b.barber_id) || new Set()).add(b.date))
  }

  const grupos = groupBlocks(filtradas).sort((a, b) =>
    periodo === 'passadas' ? b.dates[b.dates.length - 1].localeCompare(a.dates[a.dates.length - 1]) : a.dates[0].localeCompare(b.dates[0]))
  const pessoasComAusencia = new Set(filtradas.map((b) => b.barber_id)).size
  const diasNoFiltro = new Set(filtradas.map((b) => `${b.barber_id}|${b.date}`)).size

  return (
    <div className="px-4 py-4 max-w-3xl mx-auto pb-28">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-2">
          <h1 className="text-3xl tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
            Ausências
          </h1>
          <AtalhoAjuda tela="/admin/ausencias" />
          <AtalhoHistorico area="ausencias" />
        </div>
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

      <p className="text-xs -mt-4 mb-4" style={{ color: 'var(--color-gray)' }}>
        Folgas, férias, consultas e feriados. Nesses períodos o site não oferece horários.
      </p>

      {/* Filtros */}
      <div className="rounded-xl p-3 mb-4 flex flex-col gap-3" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
        <div className="flex flex-wrap gap-2">
          {([['proximas', 'Próximas'], ['passadas', 'Passadas (12 meses)'], ['outro', 'Escolher período']] as const).map(([v, r]) => (
            <button key={v} onClick={() => setPeriodo(v)} className="rounded-full px-3 py-1.5 text-xs font-medium" style={chipStyle(periodo === v)}>
              {r}
            </button>
          ))}
        </div>
        {periodo === 'outro' && (
          <div className="flex items-center gap-2 text-xs" style={{ color: 'var(--color-gray)' }}>
            <input type="date" value={de} onChange={(e) => e.target.value && setDe(e.target.value)} className="rounded-lg px-2 py-1.5 outline-none" style={campoStyle} aria-label="De" />
            até
            <input type="date" value={ate} onChange={(e) => e.target.value && setAte(e.target.value)} className="rounded-lg px-2 py-1.5 outline-none" style={campoStyle} aria-label="Até" />
          </div>
        )}
        {gerencia && visiveis.length > 1 && (
          <div className="flex gap-2 overflow-x-auto -mx-3 px-3 pb-0.5">
            <button onClick={() => setQuem('todos')} className="rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap" style={chipStyle(quem === 'todos')}>
              Todos
            </button>
            {visiveis.map((b) => {
              const n = diasPor.get(b.id)?.size ?? 0
              return (
                <button key={b.id} onClick={() => setQuem(b.id)} className="rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap" style={chipStyle(quem === b.id)}>
                  {b.name}{n > 0 && <span style={{ opacity: 0.75 }}> · {n} {n === 1 ? 'dia' : 'dias'}</span>}
                </button>
              )
            })}
          </div>
        )}
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Buscar pelo motivo (férias, médico, feriado...)"
          className="w-full rounded-lg px-3 py-2 text-sm outline-none"
          style={campoStyle}
        />
      </div>

      {loading || papel.carregando ? (
        <div className="flex items-center justify-center py-16">
          <span className="inline-block w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
        </div>
      ) : visiveis.length === 0 ? (
        <div className="rounded-xl p-6 text-center text-sm" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
          Seu acesso não está ligado a nenhum profissional. Peça ao dono do negócio para conferir o seu cadastro em Equipe.
        </div>
      ) : grupos.length === 0 ? (
        <div className="rounded-xl p-6 text-center text-sm" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
          {periodo === 'proximas' && quem === 'todos' && !termo ? 'Nenhuma ausência marcada.' : 'Nenhuma ausência com esses filtros.'}
        </div>
      ) : (
        <>
          <p className="text-xs mb-2" style={{ color: 'var(--color-gray)' }}>
            {grupos.length} {grupos.length === 1 ? 'registro' : 'registros'} · {diasNoFiltro} {diasNoFiltro === 1 ? 'dia' : 'dias'} de ausência
            {gerencia && quem === 'todos' && ` · ${pessoasComAusencia} ${pessoasComAusencia === 1 ? 'pessoa' : 'pessoas'}`}
          </p>
          <div className="flex flex-col gap-2">
            {grupos.slice(0, limite).map((group) => (
              <BlockCard
                key={group.ids.join('-')}
                group={group}
                barbers={visiveis}
                mostrarQuem={gerencia}
                passada={group.dates[group.dates.length - 1] < hoje}
                onDelete={deleteBlock}
              />
            ))}
          </div>
          {grupos.length > limite && (
            <button
              onClick={() => setLimite((l) => l + POR_PAGINA)}
              className="w-full mt-3 rounded-xl py-2.5 text-sm font-medium"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
            >
              Mostrar mais ({grupos.length - limite})
            </button>
          )}
        </>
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
    </div>
  )
}
