'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import Image from 'next/image'
import { useSearchParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useBusiness } from '@/components/business-context'
import { formatDate, nowInSaoPaulo, formatPrice } from '@/lib/slots'
import { DAY_NAMES_SHORT, DAY_NAMES } from '@/lib/constants'
import { COLUNAS_AGENDAMENTO } from '@/lib/types'
import type { Barber, Service, BarberSchedule, Appointment, BlockedSlot, ClienteResumo } from '@/lib/types'
import { AusenciaModal, useMeuPapel } from '@/components/admin/ausencia'
import { RemarcarModal } from '@/components/admin/remarcar'
import { AvisosPush } from '@/components/admin/avisos-push'
import { useVisitante } from '@/components/admin/visitante'
import { AvisoFeriado } from '@/components/admin/aviso-feriado'
import { nomeDosServicos } from '@/lib/servicos'
import { AtalhoAjuda } from '@/components/admin/atalho-ajuda'
import { alertaDeExpediente, conflitoDoHorario, type FaixaOcupada } from '@/lib/conflito-horario'

type ViewMode = 'day' | 'week'
type BarberFilter = 'all' | string // 'all' or barber slug

interface ManualBooking {
  barberId: string
  time: string
  date: string
}

export default function AgendaPage() {
  const supabase = createClient()
  const business = useBusiness()
  const today = nowInSaoPaulo()

  const [viewMode, setViewMode] = useState<ViewMode>('day')
  // ?data=AAAA-MM-DD abre direto no dia (é o link dos avisos no celular)
  const parametros = useSearchParams()
  const dataDoLink = parametros.get('data')
  // ?ag=<id> abre o detalhe do agendamento do aviso assim que a agenda carregar
  const abrirDoAviso = useRef(parametros.get('ag'))
  const [currentDate, setCurrentDate] = useState(() =>
    dataDoLink && /^\d{4}-\d{2}-\d{2}$/.test(dataDoLink) ? dataDoLink : formatDate(today)
  )
  const [filter, setFilter] = useState<BarberFilter>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('admin_barber_filter') || 'all'
    }
    return 'all'
  })

  const [barbers, setBarbers] = useState<Barber[]>([])
  const [schedules, setSchedules] = useState<BarberSchedule[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [blockedSlots, setBlockedSlots] = useState<BlockedSlot[]>([])
  const [loading, setLoading] = useState(true)

  // Modal state
  const [manualBooking, setManualBooking] = useState<ManualBooking | null>(null)
  const [detailAppointment, setDetailAppointment] = useState<Appointment | null>(null)
  const [blockFrom, setBlockFrom] = useState<ManualBooking | null>(null)
  const [remarcando, setRemarcando] = useState<Appointment | null>(null)
  // Acesso à agenda (definido pelo dono na página do profissional; o banco aplica a mesma regra):
  // só a própria, vê a equipe (consulta) ou gerencia a equipe. O dono sempre gerencia.
  const papel = useMeuPapel(business.id)
  const visitante = useVisitante()
  const podeGerenciar = papel.podeGerenciar
  const pedido = useRef(0)

  // Save filter to localStorage
  useEffect(() => {
    localStorage.setItem('admin_barber_filter', filter)
  }, [filter])

  // Fetch data
  const fetchData = useCallback(async () => {
    setLoading(true)

    const barbersRes = await supabase
      .from('barbers').select('*').eq('business_id', business.id).eq('active', true).not('slug', 'is', null).order('name')
    const barberIds = ((barbersRes.data || []) as Barber[]).map((b) => b.id)
    const [schedulesRes, servicesRes] = await Promise.all([
      supabase.from('barber_schedules').select('*').in('barber_id', barberIds),
      supabase.from('services').select('*').eq('active', true).in('barber_id', barberIds),
    ])

    setBarbers((barbersRes.data || []) as Barber[])
    setSchedules((schedulesRes.data || []) as BarberSchedule[])
    setServices((servicesRes.data || []) as Service[])
    // Os agendamentos vêm do efeito abaixo (data, visão e nível de acesso), sempre com a regra de acesso atual
    setLoading(false)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const fetchAppointments = useCallback(async (date: string, mode: ViewMode) => {
    const meuPedido = ++pedido.current
    let startDate = date
    let endDate = date

    if (mode === 'week') {
      const d = new Date(date + 'T12:00:00')
      const dayOfWeek = d.getDay()
      const start = new Date(d)
      start.setDate(d.getDate() - dayOfWeek)
      const end = new Date(start)
      end.setDate(start.getDate() + 6)
      startDate = formatDate(start)
      endDate = formatDate(end)
    }

    const [aptsRes, blockedRes] = await Promise.all([
      supabase
        .from('appointments')
        .select(`${COLUNAS_AGENDAMENTO}, service:services(*), barber:barbers!inner(*), client:clients(*)`)
        .eq('barber.business_id', business.id)
        .gte('date', startDate)
        .lte('date', endDate),
      supabase
        .from('blocked_slots')
        .select('*, barber:barbers!inner(business_id)')
        .eq('barber.business_id', business.id)
        .gte('date', startDate)
        .lte('date', endDate),
    ])

    // Quem só consulta a equipe recebe os agendamentos dos colegas por uma função à parte, sem telefone do cliente
    let daEquipe: Appointment[] = []
    if (papel.acesso === 'ver_equipe') {
      const { data } = await supabase.rpc('agenda_da_equipe', { p_business: business.id, p_de: startDate, p_ate: endDate })
      daEquipe = (data || []) as Appointment[]
    }

    if (meuPedido !== pedido.current) return // uma busca mais nova já respondeu
    const lista = [...((aptsRes.data || []) as unknown as Appointment[]), ...daEquipe]
    setAppointments(lista)
    if (abrirDoAviso.current) {
      const doAviso = lista.find((a) => a.id === abrirDoAviso.current)
      abrirDoAviso.current = null
      if (doAviso) setDetailAppointment(doAviso)
      // Tira o ?ag= do endereço para não reabrir ao recarregar
      const url = new URL(window.location.href)
      url.searchParams.delete('ag')
      window.history.replaceState(null, '', url.pathname + url.search)
    }
    setBlockedSlots((blockedRes.data || []) as BlockedSlot[])
  }, [supabase, business.id, papel.acesso])

  useEffect(() => { fetchData() }, [fetchData])

  useEffect(() => {
    fetchAppointments(currentDate, viewMode)
  }, [currentDate, viewMode, fetchAppointments])

  // Atualiza sozinha quando alguém agenda, cancela, remarca ou marca ausência (outro aparelho ou o cliente pelo site)
  const recarregar = useRef(() => {})
  useEffect(() => {
    recarregar.current = () => fetchAppointments(currentDate, viewMode)
  }, [currentDate, viewMode, fetchAppointments])
  useEffect(() => {
    let espera: ReturnType<typeof setTimeout> | undefined
    const avisar = () => {
      clearTimeout(espera)
      espera = setTimeout(() => recarregar.current(), 400)
    }
    const canal = supabase
      .channel(`agenda-${business.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'appointments' }, avisar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'blocked_slots' }, avisar)
      .subscribe()
    // Ao voltar para a aba ou desbloquear o celular, confere de novo (a conexão pode ter caído)
    const aoVoltar = () => { if (document.visibilityState === 'visible') avisar() }
    document.addEventListener('visibilitychange', aoVoltar)
    return () => {
      clearTimeout(espera)
      document.removeEventListener('visibilitychange', aoVoltar)
      supabase.removeChannel(canal)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Date nav
  function changeDate(days: number) {
    const d = new Date(currentDate + 'T12:00:00')
    d.setDate(d.getDate() + days)
    setCurrentDate(formatDate(d))
  }

  function goToday() {
    setCurrentDate(formatDate(nowInSaoPaulo()))
  }

  // Quem só vê a própria agenda enxerga apenas a si mesmo
  const visiveis = papel.veEquipe ? barbers : barbers.filter((b) => b.id === papel.meuBarberId)
  // Filtered barbers (um filtro salvo de outro negócio ou de alguém que saiu vale como "Todos")
  const filtroValido = filter !== 'all' && visiveis.some((b) => b.slug === filter)
  const filteredBarbers = filtroValido ? visiveis.filter((b) => b.slug === filter) : visiveis
  // Cor fixa de cada profissional, para identificar os horários na visão Semana
  const corDo = (barberId: string) => CORES_EQUIPE[Math.max(0, barbers.findIndex((b) => b.id === barberId)) % CORES_EQUIPE.length]

  // Altura da barra de data grudada no topo: os nomes dos profissionais grudam logo abaixo dela.
  const paginaRef = useRef<HTMLDivElement>(null)
  const barraRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const pagina = paginaRef.current
    const barra = barraRef.current
    if (!pagina || !barra) return
    const medir = () => pagina.style.setProperty('--barra-agenda', `${barra.offsetHeight}px`)
    medir()
    const ro = new ResizeObserver(medir)
    ro.observe(barra)
    return () => ro.disconnect()
  }, [])

  // Get display date label
  const dateObj = new Date(currentDate + 'T12:00:00')
  const dateLabel = dateObj.toLocaleDateString('pt-BR', {
    weekday: 'short', day: 'numeric', month: 'short',
  })

  return (
    <div className="px-4 py-4" ref={paginaRef}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-3 mb-4">
        <h1
          className="text-3xl tracking-wide"
          style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
        >
          Agenda
        </h1>
        <AtalhoAjuda tela="/admin/agenda" />
        {!visitante && <AvisosPush businessId={business.id} />}
      </div>
      {!loading && papel.acesso === 'gerenciar_equipe' && (
        <AvisoFeriado
          businessId={business.id}
          barbers={barbers}
          schedules={schedules}
          onVerDia={(d) => { setViewMode('day'); setCurrentDate(d) }}
          onFechado={() => fetchAppointments(currentDate, viewMode)}
        />
      )}

      {/* Sticky date nav — sticks below mobile top bar (top-14) and at top on desktop */}
      <div
        ref={barraRef}
        className="sticky top-[calc(var(--faixa-demo,0px)+3.5rem)] md:top-[var(--faixa-demo,0px)] z-10 -mx-4 px-4 py-2 mb-3"
        style={{ backgroundColor: 'var(--color-bg)', borderBottom: '1px solid var(--color-border)' }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            <button
              onClick={() => setViewMode('day')}
              className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
              style={{
                backgroundColor: viewMode === 'day' ? 'var(--color-primary)' : 'transparent',
                color: viewMode === 'day' ? 'var(--color-on-primary)' : 'var(--color-gray)',
                border: `1px solid ${viewMode === 'day' ? 'var(--color-primary)' : 'var(--color-border)'}`,
              }}
            >
              Dia
            </button>
            <button
              onClick={() => setViewMode('week')}
              className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors"
              style={{
                backgroundColor: viewMode === 'week' ? 'var(--color-primary)' : 'transparent',
                color: viewMode === 'week' ? 'var(--color-on-primary)' : 'var(--color-gray)',
                border: `1px solid ${viewMode === 'week' ? 'var(--color-primary)' : 'var(--color-border)'}`,
              }}
            >
              Semana
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={() => changeDate(viewMode === 'week' ? -7 : -1)} className="p-1.5" style={{ color: 'var(--color-gray)' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6"/></svg>
            </button>
            <button
              onClick={goToday}
              className="text-xs font-medium px-2 py-1 rounded"
              style={{ color: currentDate === formatDate(today) ? 'var(--color-accent)' : 'var(--color-gray)' }}
            >
              Hoje
            </button>
            <span
              className="text-sm font-medium min-w-[120px] text-center"
              style={{ color: currentDate === formatDate(today) ? 'var(--color-accent)' : 'var(--color-text)' }}
            >
              {dateLabel}
            </span>
            <button onClick={() => changeDate(viewMode === 'week' ? 7 : 1)} className="p-1.5" style={{ color: 'var(--color-gray)' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18l6-6-6-6"/></svg>
            </button>
          </div>
        </div>
      </div>

      {/* Filtro por profissional: só aparece com 2 ou mais; desliza para o lado no celular */}
      {visiveis.length > 1 && (
        <div className="flex items-center gap-2 mb-4 -mx-4 px-4 overflow-x-auto pb-1">
          <FilterButton label="Todos" active={!filtroValido} onClick={() => setFilter('all')} />
          {visiveis.map((b) => (
            <FilterButton key={b.id} label={b.name} active={filter === b.slug} onClick={() => setFilter(b.slug!)} />
          ))}
        </div>
      )}

      {loading || papel.carregando ? (
        <div className="flex items-center justify-center py-16">
          <span className="inline-block w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
        </div>
      ) : viewMode === 'day' ? (
        <DayView
          date={currentDate}
          barbers={filteredBarbers}
          schedules={schedules}
          appointments={appointments}
          blockedSlots={blockedSlots}
          services={services}
          podeMarcar={podeGerenciar}
          onSlotClick={(barberId, time) => { if (podeGerenciar(barberId)) setManualBooking({ barberId, time, date: currentDate }) }}
          onAppointmentClick={(apt) => setDetailAppointment(apt)}
        />
      ) : (
        <WeekView
          startDate={currentDate}
          barbers={filteredBarbers}
          schedules={schedules}
          appointments={appointments}
          blockedSlots={blockedSlots}
          corDo={corDo}
          onAppointmentClick={(apt) => setDetailAppointment(apt)}
        />
      )}

      {/* Manual booking modal */}
      {manualBooking && (
        <ManualBookingModal
          barberId={manualBooking.barberId}
          date={manualBooking.date}
          time={manualBooking.time}
          services={services}
          barbers={barbers}
          schedules={schedules}
          blockedSlots={blockedSlots}
          onClose={() => setManualBooking(null)}
          onSaved={() => {
            setManualBooking(null)
            fetchAppointments(currentDate, viewMode)
          }}
          onBlock={podeGerenciar(manualBooking.barberId) ? (barberId, date, time) => {
            setManualBooking(null)
            setBlockFrom({ barberId, date, time })
          } : undefined}
        />
      )}

      {/* Block slot modal (opened from free slot shortcut) */}
      {blockFrom && (
        <AusenciaModal
          barbers={barbers.filter((b) => podeGerenciar(b.id))}
          permitirTodos={papel.acesso === 'gerenciar_equipe'}
          rotulo={business.staff_label || 'Profissional'}
          defaultBarberId={blockFrom.barberId}
          defaultDate={blockFrom.date}
          defaultStartTime={blockFrom.time}
          onClose={() => setBlockFrom(null)}
          onSaved={() => {
            setBlockFrom(null)
            fetchAppointments(currentDate, viewMode)
          }}
        />
      )}

      {/* Appointment detail modal */}
      {detailAppointment && (
        <AppointmentDetailModal
          appointment={detailAppointment}
          podeAlterar={podeGerenciar(detailAppointment.barber_id)}
          onClose={() => setDetailAppointment(null)}
          onCancelled={() => {
            setDetailAppointment(null)
            fetchAppointments(currentDate, viewMode)
          }}
          onRemarcar={() => {
            setRemarcando(detailAppointment)
            setDetailAppointment(null)
          }}
          onAtualizado={() => fetchAppointments(currentDate, viewMode)}
        />
      )}

      {remarcando && (
        <RemarcarModal
          appointment={remarcando}
          barbers={barbers.filter((b) => podeGerenciar(b.id))}
          services={services}
          schedules={schedules}
          rotulo={business.staff_label || 'Profissional'}
          onClose={() => setRemarcando(null)}
          onSaved={() => {
            setRemarcando(null)
            fetchAppointments(currentDate, viewMode)
          }}
        />
      )}
    </div>
  )
}

/* Cores dos profissionais na visão Semana (na ordem da lista da equipe) */
const CORES_EQUIPE = ['#e0a83a', '#4f9be0', '#e0607f', '#4fb87a', '#a77be0', '#e07f3a', '#3ab8b8', '#b8b83a']

/* ---------- Filter Button ---------- */

function FilterButton({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="px-4 py-2 rounded-xl text-xs font-semibold transition-colors min-h-[40px] shrink-0 whitespace-nowrap"
      style={{
        backgroundColor: active ? 'var(--color-primary)' : 'transparent',
        color: active ? 'var(--color-on-primary)' : 'var(--color-gray)',
        border: `1px solid ${active ? 'var(--color-primary)' : 'var(--color-border)'}`,
      }}
    >
      {label}
    </button>
  )
}

/* ---------- Day View ---------- */

function DayView({
  date,
  barbers,
  schedules,
  appointments,
  blockedSlots,
  services,
  podeMarcar,
  onSlotClick,
  onAppointmentClick,
}: {
  date: string
  barbers: Barber[]
  schedules: BarberSchedule[]
  appointments: Appointment[]
  blockedSlots: BlockedSlot[]
  services: Service[]
  podeMarcar: (barberId: string) => boolean
  onSlotClick: (barberId: string, time: string) => void
  onAppointmentClick: (apt: Appointment) => void
}) {
  const dateObj = new Date(date + 'T12:00:00')
  const dow = dateObj.getDay()

  const nowSP = nowInSaoPaulo()
  const isToday = date === formatDate(nowSP)
  const currentTimeStr = `${String(nowSP.getHours()).padStart(2, '0')}:${String(nowSP.getMinutes()).padStart(2, '0')}`

  // Uma coluna por profissional, lado a lado. Com 3 ou mais, cada coluna tem largura mínima (180 px)
  // e a agenda desliza para o lado no celular; no computador cabem todas.
  // Os nomes ficam numa faixa própria, grudada abaixo da barra de data ao rolar para baixo,
  // e acompanham a rolagem lateral das colunas (nos dois sentidos).
  const desliza = barbers.length > 2
  const colunas = { gridTemplateColumns: `repeat(${barbers.length || 1}, minmax(${desliza ? '180px' : '0'}, 1fr))` }
  const nomesRef = useRef<HTMLDivElement>(null)
  const corpoRef = useRef<HTMLDivElement>(null)
  const acompanhar = (origem: HTMLDivElement | null, destino: HTMLDivElement | null) => {
    if (origem && destino && destino.scrollLeft !== origem.scrollLeft) destino.scrollLeft = origem.scrollLeft
  }

  return (
    <>
    <div
      ref={nomesRef}
      onScroll={() => acompanhar(nomesRef.current, corpoRef.current)}
      className={`sticky z-[9] top-[calc(var(--faixa-demo,0px)+3.5rem+var(--barra-agenda,0px))] md:top-[calc(var(--faixa-demo,0px)+var(--barra-agenda,0px))] pb-2 ${desliza ? '-mx-4 px-4 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden' : ''}`}
      style={{ backgroundColor: 'var(--color-bg)' }}
    >
      <div className="grid gap-2 md:gap-4" style={colunas}>
        {barbers.map((barber) => (
          <BarberColumnHeader key={barber.id} name={barber.name} />
        ))}
      </div>
    </div>
    <div
      ref={corpoRef}
      onScroll={() => acompanhar(corpoRef.current, nomesRef.current)}
      className={desliza ? '-mx-4 px-4 overflow-x-auto pb-2' : ''}
    >
    <div className="grid gap-2 md:gap-4" style={colunas}>
      {barbers.map((barber) => {
        const schedule = schedules.find(
          (s) => s.barber_id === barber.id && s.day_of_week === dow && s.active
        )

        if (!schedule) {
          return (
            <div key={barber.id}>
              <div
                className="rounded-xl p-6 text-center text-sm"
                style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-gray)' }}
              >
                Sem expediente neste dia
              </div>
            </div>
          )
        }

        // Generate time slots
        const slots = generateTimeSlots(schedule)
        // Current slot: last slot whose time is ≤ now (exact slot containing current time)
        const currentSlotTime = isToday
          ? slots.reduce((found, t) => (t <= currentTimeStr ? t : found), '')
          : ''
        const barberAppointments = appointments.filter(
          (a) => a.barber_id === barber.id && a.date === date
        )
        const barberBlocked = blockedSlots.filter(
          (b) => b.barber_id === barber.id && b.date === date
        )

        // Agendamento que começa num horário da grade ocupa um card só, da altura dos horários que ele cobre
        const fimDo = (a: Appointment) => (a.fim_ocupado ?? a.end_time).substring(0, 5)
        const cobertos = new Set<string>()
        for (const a of barberAppointments) {
          const ini = a.start_time.substring(0, 5)
          if (!ocupaHorario(a) || !slots.includes(ini)) continue
          for (const t of slots) if (t > ini && t < fimDo(a)) cobertos.add(t)
        }

        return (
          <div key={barber.id}>
            <div className="flex flex-col gap-1">
              {slots.map((time) => {
                if (cobertos.has(time)) return null
                // Falta libera o horário, igual ao cancelado: o card fica dividido para permitir encaixe
                const apt = barberAppointments.find(
                  (a) => a.start_time.substring(0, 5) === time && ocupaHorario(a)
                )
                const spanningApt = !apt ? barberAppointments.find(
                  (a) => ocupaHorario(a) && time > a.start_time.substring(0, 5) && time < (a.fim_ocupado ?? a.end_time).substring(0, 5)
                ) : undefined
                const liberadoApt = barberAppointments.find(
                  (a) => a.start_time.substring(0, 5) === time && a.status === 'active' && a.presenca === 'faltou'
                ) ?? barberAppointments.find(
                  (a) => a.start_time.substring(0, 5) === time && a.status === 'cancelled'
                )
                const isBlocked = barberBlocked.some((b) => {
                  const bStart = b.start_time.substring(0, 5)
                  const bEnd = b.end_time.substring(0, 5)
                  return time >= bStart && time < bEnd
                })
                const isCurrentHour = time === currentSlotTime

                if (apt) {
                  const seus = slots.filter((t) => t > time && t < fimDo(apt))
                  const linhas = 1 + seus.length
                  const agora = isCurrentHour || seus.includes(currentSlotTime)
                  return (
                    <button
                      key={time}
                      onClick={() => onAppointmentClick(apt)}
                      className={`w-full text-left rounded-lg px-3 flex items-center gap-2 overflow-hidden transition-colors ${linhas > 1 ? '' : 'justify-between'}`}
                      style={{
                        height: linhas * 44 + (linhas - 1) * 4,
                        backgroundColor: agora ? 'rgba(234,179,8,0.18)' : 'color-mix(in srgb, var(--color-primary) 20%, transparent)',
                        border: `1px solid ${agora ? 'rgba(234,179,8,0.7)' : 'var(--color-primary)'}`,
                      }}
                    >
                      {linhas > 1 ? (
                        <span className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2 gap-y-2 min-w-0">
                          <span className="text-xs font-mono font-bold" style={{ color: 'var(--color-text)' }}>{time}</span>
                          <span className="text-sm font-medium truncate" style={{ color: 'var(--color-text)' }}>
                            {(apt.client?.name || apt.client_name || 'Cliente').split(' ')[0]}
                          </span>
                          <span className="text-xs font-mono font-bold" style={{ color: 'var(--color-text)' }}>{apt.end_time.substring(0, 5)}</span>
                          <span className="text-xs leading-tight" style={{ color: 'var(--color-gray)' }}>
                            {nomeDosServicos(apt)}
                          </span>
                        </span>
                      ) : (
                        <>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="text-xs font-mono font-bold" style={{ color: 'var(--color-text)' }}>{time}</span>
                            <span className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>
                              {(apt.client?.name || apt.client_name || 'Cliente').split(' ')[0]}
                            </span>
                          </div>
                          <span className="text-[10px] text-right leading-tight" style={{ color: 'var(--color-gray)' }}>
                            {nomeDosServicos(apt)}
                          </span>
                        </>
                      )}
                    </button>
                  )
                }

                if (spanningApt) {
                  return (
                    <button
                      key={time}
                      onClick={() => onAppointmentClick(spanningApt)}
                      className="w-full text-left rounded-lg px-3 flex items-center justify-between gap-2 h-[44px] overflow-hidden transition-colors"
                      style={{
                        backgroundColor: isCurrentHour ? 'rgba(234,179,8,0.12)' : 'color-mix(in srgb, var(--color-primary) 10%, transparent)',
                        border: `1px solid ${isCurrentHour ? 'rgba(234,179,8,0.5)' : 'color-mix(in srgb, var(--color-primary) 50%, transparent)'}`,
                      }}
                    >
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-bold" style={{ color: 'var(--color-gray)' }}>{time}</span>
                        <span className="text-xs" style={{ color: 'var(--color-gray)' }}>
                          {(spanningApt.client?.name || spanningApt.client_name || 'Cliente').split(' ')[0]}
                        </span>
                      </div>
                      <span className="text-[10px] text-right leading-tight" style={{ color: 'var(--color-faint)' }}>
                        {nomeDosServicos(spanningApt)}
                      </span>
                    </button>
                  )
                }

                if (isBlocked) {
                  return (
                    <div
                      key={time}
                      className="rounded-lg px-3 flex items-center gap-2 h-[44px]"
                      style={{
                        backgroundColor: isCurrentHour ? 'rgba(234,179,8,0.06)' : 'var(--color-surface-2)',
                        border: `1px solid ${isCurrentHour ? 'rgba(234,179,8,0.3)' : 'var(--color-border)'}`,
                      }}
                    >
                      <span className="text-xs font-mono" style={{ color: 'var(--color-faint)' }}>{time}</span>
                      <span className="text-xs" style={{ color: 'var(--color-faint)' }}>Ausente</span>
                    </div>
                  )
                }

                if (liberadoApt) {
                  const faltou = liberadoApt.status === 'active'
                  return (
                    <div
                      key={time}
                      className="w-full rounded-lg flex items-center min-h-[44px] overflow-hidden"
                      style={{ border: `1px solid ${isCurrentHour ? 'rgba(234,179,8,0.3)' : 'var(--color-error-bg)'}` }}
                    >
                      {/* Left: cancelled info — click to see details */}
                      <button
                        onClick={() => onAppointmentClick(liberadoApt)}
                        aria-label={faltou ? `Cliente faltou: ${liberadoApt.client?.name || liberadoApt.client_name || 'Cliente'}` : 'Agendamento cancelado'}
                        className="flex items-center gap-2 px-3 py-2.5 flex-1 min-w-0"
                        style={{ backgroundColor: isCurrentHour ? 'rgba(234,179,8,0.05)' : 'var(--color-error-bg)' }}
                      >
                        <span className="text-xs font-mono shrink-0" style={{ color: 'var(--color-faint)' }}>{time}</span>
                        {faltou ? (
                          <MarcaPresenca presenca="faltou" decorativo />
                        ) : (
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--color-error)" strokeWidth="2.5" strokeLinecap="round" className="shrink-0">
                            <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
                          </svg>
                        )}
                      </button>
                      {/* Divider */}
                      <div className="w-px self-stretch" style={{ backgroundColor: isCurrentHour ? 'rgba(234,179,8,0.3)' : 'var(--color-error-bg)' }} />
                      {/* Right: available slot — click to book */}
                      <button
                        onClick={() => onSlotClick(barber.id, time)}
                        disabled={!podeMarcar(barber.id)}
                        className="px-3 py-2.5 text-xs font-medium shrink-0 disabled:cursor-default"
                        style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-faint)' }}
                      >
                        Disponível
                      </button>
                    </div>
                  )
                }

                // Free slot
                return (
                  <button
                    key={time}
                    onClick={() => onSlotClick(barber.id, time)}
                    disabled={!podeMarcar(barber.id)}
                    className="w-full text-left rounded-lg px-3 flex items-center gap-2 h-[44px] transition-colors disabled:cursor-default"
                    style={{
                      backgroundColor: isCurrentHour ? 'rgba(234,179,8,0.08)' : 'var(--color-surface)',
                      border: `1px solid ${isCurrentHour ? 'rgba(234,179,8,0.4)' : 'var(--color-border)'}`,
                    }}
                  >
                    <span className="text-xs font-mono font-bold" style={{ color: 'var(--color-text)' }}>{time}</span>
                    <span className="text-xs" style={{ color: isCurrentHour ? 'rgba(234,179,8,0.6)' : 'var(--color-faint)' }}>Disponível</span>
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
    </div>
    </>
  )
}

/* ---------- Week View ---------- */

function WeekView({
  startDate,
  barbers,
  schedules,
  appointments: todosAgendamentos,
  blockedSlots: todosBloqueios,
  corDo,
  onAppointmentClick,
}: {
  startDate: string
  barbers: Barber[]
  schedules: BarberSchedule[]
  appointments: Appointment[]
  blockedSlots: BlockedSlot[]
  corDo: (barberId: string) => string
  onAppointmentClick: (apt: Appointment) => void
}) {
  // Só os profissionais do filtro
  const ids = new Set(barbers.map((b) => b.id))
  const appointments = todosAgendamentos.filter((a) => ids.has(a.barber_id))
  const blockedSlots = todosBloqueios.filter((b) => ids.has(b.barber_id))
  const variosProfissionais = barbers.length > 1
  const d = new Date(startDate + 'T12:00:00')
  const dayOfWeek = d.getDay()
  const weekStart = new Date(d)
  weekStart.setDate(d.getDate() - dayOfWeek)

  const days: string[] = []
  for (let i = 0; i < 7; i++) {
    const day = new Date(weekStart)
    day.setDate(weekStart.getDate() + i)
    days.push(formatDate(day))
  }

  return (
    <div className="overflow-x-auto">
      {variosProfissionais && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mb-3 text-xs" style={{ color: 'var(--color-gray)' }}>
          {barbers.map((b) => (
            <span key={b.id} className="flex items-center gap-1.5">
              <span className="inline-block w-2.5 h-2.5 rounded-full" style={{ backgroundColor: corDo(b.id) }} />
              {b.name}
            </span>
          ))}
        </div>
      )}
      <div className="min-w-[700px]">
        {/* Header */}
        <div className="grid grid-cols-8 gap-1 mb-2">
          <div className="text-xs py-2 text-center" style={{ color: 'var(--color-gray)' }}>Horário</div>
          {days.map((dayStr, i) => {
            const dayDate = new Date(dayStr + 'T12:00:00')
            const isToday = dayStr === formatDate(nowInSaoPaulo())
            return (
              <div
                key={dayStr}
                className="text-center py-2 rounded-lg"
                style={{ backgroundColor: isToday ? 'color-mix(in srgb, var(--color-primary) 15%, transparent)' : 'transparent' }}
              >
                <div className="text-[10px] font-medium" style={{ color: 'var(--color-gray)' }}>
                  {DAY_NAMES_SHORT[i]}
                </div>
                <div
                  className="text-sm font-bold"
                  style={{ color: isToday ? 'var(--color-accent)' : 'var(--color-text)' }}
                >
                  {dayDate.getDate()}
                </div>
              </div>
            )
          })}
        </div>

        {/* Time rows */}
        {generateHourSlots().map((time) => (
          <div key={time} className="grid grid-cols-8 gap-1 mb-1">
            <div className="text-[10px] font-mono py-2 text-right pr-2" style={{ color: 'var(--color-gray)' }}>
              {time}
            </div>
            {days.map((dayStr) => {
              const dayAppts = appointments.filter(
                (a) => a.date === dayStr && a.start_time.substring(0, 5) === time && a.status === 'active'
              )
              const spanningAppt = dayAppts.length === 0 ? appointments.find(
                (a) => a.date === dayStr && ocupaHorario(a) && time > a.start_time.substring(0, 5) && time < (a.fim_ocupado ?? a.end_time).substring(0, 5)
              ) : undefined
              const isBlocked = blockedSlots.some(
                (b) => b.date === dayStr && b.start_time.substring(0, 5) <= time && b.end_time.substring(0, 5) > time
              )

              // Vários profissionais no mesmo horário: uma etiqueta por pessoa, na cor dela
              if (dayAppts.length > 1) {
                return (
                  <div key={dayStr} className="flex flex-wrap gap-0.5">
                    {dayAppts.map((a) => (
                      <button
                        key={a.id}
                        onClick={() => onAppointmentClick(a)}
                        title={`${a.barber?.name ?? ''}: ${a.client?.name || a.client_name || 'Cliente'}`}
                        className="rounded px-1.5 py-1 text-[10px] font-bold"
                        style={{ backgroundColor: corDo(a.barber_id), color: '#141414' }}
                      >
                        {a.barber?.name?.charAt(0)}
                      </button>
                    ))}
                  </div>
                )
              }

              if (dayAppts.length === 1) {
                const a = dayAppts[0]
                const cor = variosProfissionais ? corDo(a.barber_id) : 'var(--color-primary)'
                return (
                  <button
                    key={dayStr}
                    onClick={() => onAppointmentClick(a)}
                    className="rounded px-1 py-1.5 text-[10px] truncate text-left transition-colors"
                    style={{ backgroundColor: `color-mix(in srgb, ${cor} 28%, transparent)`, border: `1px solid ${cor}`, borderLeftWidth: variosProfissionais ? 4 : 1 }}
                  >
                    <span style={{ color: 'var(--color-text)' }}>
                      {(a.client?.name || a.client_name || nomeDosServicos(a) || '').split(' ')[0]}
                    </span>
                    {a.presenca === 'faltou' && <MarcaPresenca presenca="faltou" pequeno />}
                  </button>
                )
              }

              if (spanningAppt) {
                return (
                  <button
                    key={dayStr}
                    onClick={() => onAppointmentClick(spanningAppt)}
                    className="rounded px-1 py-1.5 text-[10px] truncate text-left transition-colors"
                    style={(() => {
                      const cor = variosProfissionais ? corDo(spanningAppt.barber_id) : 'var(--color-primary)'
                      return { backgroundColor: `color-mix(in srgb, ${cor} 12%, transparent)`, border: `1px solid color-mix(in srgb, ${cor} 40%, transparent)`, borderLeftWidth: variosProfissionais ? 4 : 1 }
                    })()}
                  >
                    <span style={{ color: 'var(--color-gray)' }}>
                      {(spanningAppt.client?.name || spanningAppt.client_name || nomeDosServicos(spanningAppt) || '').split(' ')[0]}
                    </span>
                  </button>
                )
              }

              if (isBlocked) {
                return (
                  <div
                    key={dayStr}
                    className="rounded px-1 py-1.5"
                    style={{ backgroundColor: 'var(--color-surface-3)', border: '1px solid var(--color-border)' }}
                  />
                )
              }

              return (
                <div
                  key={dayStr}
                  className="rounded px-1 py-1.5"
                  style={{ border: '1px solid var(--color-border)' }}
                />
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ---------- Manual Booking Modal ---------- */

function ManualBookingModal({
  barberId,
  date,
  time,
  services,
  barbers,
  schedules,
  blockedSlots,
  onClose,
  onSaved,
  onBlock,
}: {
  barberId: string
  date: string
  time: string
  services: Service[]
  barbers: Barber[]
  schedules: BarberSchedule[]
  blockedSlots: BlockedSlot[]
  onClose: () => void
  onSaved: () => void
  onBlock?: (barberId: string, date: string, time: string) => void
}) {
  const supabase = createClient()
  const barber = barbers.find((b) => b.id === barberId)
  const barberServices = services.filter((s) => s.barber_id === barberId)

  const [clientName, setClientName] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [serviceId, setServiceId] = useState(barberServices[0]?.id || '')
  const [extraIds, setExtraIds] = useState<string[]>([])
  const extrasValidos = extraIds.filter((id) => id !== serviceId)
  const escolhidos = [serviceId, ...extrasValidos].map((id) => barberServices.find((s) => s.id === id)).filter((s): s is Service => !!s)
  const duracaoTotal = escolhidos.reduce((t, s) => t + s.duration_minutes, 0)
  const intervalo = Math.max(0, ...escolhidos.map((s) => s.intervalo_minutos ?? 0))
  const [selectedTime, setSelectedTime] = useState(time)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [faixas, setFaixas] = useState<FaixaOcupada[]>([])

  // Horários já ocupados do profissional no dia: avisa antes de salvar se os serviços não cabem
  const buscarFaixas = useCallback(async () => {
    const { data } = await supabase.rpc('get_busy_ranges', { p_barber: barberId, p_date: date })
    return (data || []) as FaixaOcupada[]
  }, [supabase, barberId, date])
  async function carregarFaixas() {
    const lista = await buscarFaixas()
    setFaixas(lista)
    return lista
  }
  useEffect(() => {
    let ativo = true
    buscarFaixas().then((lista) => { if (ativo) setFaixas(lista) })
    return () => { ativo = false }
  }, [buscarFaixas])

  const aviso = selectedTime && duracaoTotal > 0
    ? conflitoDoHorario(selectedTime, duracaoTotal, intervalo, faixas, extrasValidos.length > 0)
    : null

  // Fora do expediente (almoço, hora extra, ausência): só alerta; a pessoa confirma em "Agendar mesmo assim"
  const diaDaSemana = new Date(date + 'T12:00:00').getDay()
  const expediente = schedules.find((s) => s.barber_id === barberId && s.day_of_week === diaDaSemana && s.active)
  const ausencias = blockedSlots.filter((b) => b.barber_id === barberId && b.date === date)
  const alerta = selectedTime && duracaoTotal > 0 && !aviso
    ? alertaDeExpediente(selectedTime, duracaoTotal, expediente, ausencias, barber?.name ?? '', extrasValidos.length > 0)
    : null
  const [confirmado, setConfirmado] = useState<string | null>(null)
  const liberado = !alerta || confirmado === alerta

  // Clientes já atendidos: a partir de 3 letras (ou dígitos do telefone), sugere para preencher nome e telefone
  const business = useBusiness()
  const [clientes, setClientes] = useState<ClienteResumo[]>([])
  const [escolhido, setEscolhido] = useState<string | null>(null)
  useEffect(() => {
    let ativo = true
    supabase.rpc('clientes_do_negocio', { p_business: business.id }).then(({ data }) => {
      if (ativo) setClientes((data || []) as ClienteResumo[])
    })
    return () => { ativo = false }
  }, [supabase, business.id])
  const sugestoes = sugerirClientes(clientes, clientName, escolhido)

  async function handleSave() {
    if (!clientName.trim() || !serviceId || !liberado) return
    setSaving(true)
    setError(null)

    const service = barberServices.find((s) => s.id === serviceId)
    if (!service) return

    const [h, m] = selectedTime.split(':').map(Number)
    const endMin = h * 60 + m + duracaoTotal
    const endTime = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`

    const { error: insertError } = await supabase.from('appointments').insert({
      barber_id: barberId,
      client_id: null,
      client_name: clientName.trim(),
      client_phone: clientPhone.trim() || null,
      service_id: serviceId,
      extras: extrasValidos,
      date,
      start_time: selectedTime,
      end_time: endTime,
      status: 'active',
      created_by: 'barber',
    })

    if (insertError) {
      if (insertError.code === '23P01') {
        // Alguém pode ter marcado com o modal aberto: recarrega e explica o que atrapalha
        const atual = await carregarFaixas()
        setError(
          conflitoDoHorario(selectedTime, duracaoTotal, intervalo, atual, extrasValidos.length > 0)
            ?? 'Esse horário já está ocupado. Escolha outro horário.'
        )
      } else {
        setError('Não foi possível salvar o agendamento. Tente de novo.')
      }
      setSaving(false)
      return
    }

    onSaved()
  }

  return (
    <ModalOverlay onClose={onClose}>
      <h2
        className="text-3xl mb-1 tracking-wide"
        style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
      >
        Agendamento manual
      </h2>
      <p className="text-xs mb-5" style={{ color: 'var(--color-gray)' }}>
        {barber?.name} — {new Date(date + 'T12:00:00').toLocaleDateString('pt-BR')}
      </p>

      <div className="flex flex-col gap-3">
        <div>
          <InputField label="Nome do cliente" value={clientName} onChange={(v) => { setClientName(v); setEscolhido(null) }} required />
          {sugestoes.length > 0 && (
            <ul className="mt-1 rounded-xl overflow-hidden" style={{ border: '1px solid var(--color-border)', backgroundColor: 'var(--color-surface-2)' }}>
              {sugestoes.map((c) => (
                <li key={c.fone}>
                  <button
                    type="button"
                    onClick={() => { setClientName(c.nome); setClientPhone(c.telefone); setEscolhido(c.fone) }}
                    className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left text-sm min-h-[44px]"
                    style={{ borderTop: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                  >
                    <span className="truncate">{c.nome}</span>
                    <span className="shrink-0 text-xs tabular-nums" style={{ color: 'var(--color-gray)' }}>{c.telefone}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <InputField label="Telefone (opcional)" value={clientPhone} onChange={(v) => { setClientPhone(v); setEscolhido(null) }} />
        <div>
          <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Serviço</label>
          <select
            value={serviceId}
            onChange={(e) => { setServiceId(e.target.value); setError(null) }}
            className="w-full rounded-xl px-4 py-3 text-sm outline-none min-h-[48px]"
            style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
          >
            {barberServices.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} — {s.duration_minutes}min — {formatPrice(s.price)}
              </option>
            ))}
          </select>
        </div>
        {barberServices.length > 1 && (
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Fazer junto (opcional)</label>
            <div className="flex flex-wrap gap-2">
              {barberServices.filter((s) => s.id !== serviceId).map((s) => {
                const ativo = extrasValidos.includes(s.id)
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={ativo}
                    disabled={!ativo && extrasValidos.length >= 4}
                    onClick={() => { setExtraIds(ativo ? extrasValidos.filter((x) => x !== s.id) : [...extrasValidos, s.id]); setError(null) }}
                    className="rounded-full px-3 py-1.5 text-xs font-medium disabled:opacity-40"
                    style={{
                      backgroundColor: ativo ? 'var(--color-primary)' : 'transparent',
                      color: ativo ? 'var(--color-on-primary)' : 'var(--color-gray)',
                      border: `1px solid ${ativo ? 'var(--color-primary)' : 'var(--color-border)'}`,
                    }}
                  >
                    {ativo ? '✓ ' : '+ '}{s.name}
                  </button>
                )
              })}
            </div>
            {extrasValidos.length > 0 && (
              <p className="text-xs mt-1.5" style={{ color: 'var(--color-gray)' }}>
                Total: {duracaoTotal} min — {formatPrice(escolhidos.reduce((t, s) => t + Number(s.price), 0))}
              </p>
            )}
          </div>
        )}
        <InputField label="Horário" value={selectedTime} onChange={(v) => { setSelectedTime(v); setError(null) }} type="time" />
      </div>

      {(aviso || error) && (
        <div role="alert" className="mt-3 rounded-lg px-3 py-2 text-xs" style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)' }}>
          {aviso || error}
        </div>
      )}

      {alerta && !error && (
        <div className="mt-3">
          <div role="alert" className="rounded-lg px-3 py-2 text-xs" style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)' }}>
            {alerta}
          </div>
          <label className="mt-2 flex items-center gap-2 text-sm cursor-pointer" style={{ color: 'var(--color-text)' }}>
            <input type="checkbox" checked={confirmado === alerta} onChange={(e) => setConfirmado(e.target.checked ? alerta : null)} />
            Agendar mesmo assim
          </label>
        </div>
      )}

      <div className="flex gap-2 mt-5">
        <button onClick={onClose} className="flex-1 rounded-xl py-3 text-sm min-h-[48px]" style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
          Cancelar
        </button>
        <button
          onClick={handleSave}
          disabled={saving || !clientName.trim() || !liberado}
          className="flex-1 rounded-xl py-3 text-sm font-semibold min-h-[48px] disabled:opacity-50"
          style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
        >
          {saving ? 'Salvando...' : 'Salvar'}
        </button>
      </div>

      {onBlock && (
      <div className="mt-2">
        <button
          onClick={() => onBlock(barberId, date, selectedTime)}
          className="w-full rounded-xl py-2.5 text-sm font-medium min-h-[44px] transition-colors"
          style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
        >
          Marcar ausência neste horário
        </button>
      </div>
      )}
    </ModalOverlay>
  )
}

/* ---------- Appointment Detail Modal ---------- */

function AppointmentDetailModal({
  appointment,
  podeAlterar,
  onClose,
  onCancelled,
  onRemarcar,
  onAtualizado,
}: {
  appointment: Appointment
  /** Falso quando é agenda de um colega que a pessoa só consulta */
  podeAlterar: boolean
  onClose: () => void
  onCancelled: () => void
  onRemarcar: () => void
  /** Presença marcada: atualiza a agenda sem fechar o detalhe */
  onAtualizado: () => void
}) {
  const supabase = createClient()
  const business = useBusiness()
  const [cancelling, setCancelling] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [presenca, setPresenca] = useState(appointment.presenca ?? null)
  const [marcando, setMarcando] = useState(false)
  const [erroPresenca, setErroPresenca] = useState<string | null>(null)
  const agora = nowInSaoPaulo()
  const horaAgora = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`
  const jaComecou = `${appointment.date} ${appointment.start_time.slice(0, 5)}` <= `${formatDate(agora)} ${horaAgora}`

  // Horário que já passou conta como atendido; só a falta é marcada (e pode ser desfeita)
  async function marcarFalta() {
    const novo = presenca === 'faltou' ? null : 'faltou'
    setMarcando(true)
    setErroPresenca(null)
    const { error } = await supabase.from('appointments').update({ presenca: novo }).eq('id', appointment.id)
    setMarcando(false)
    if (error) {
      setErroPresenca(error.code === '23P01'
        ? 'Este horário já foi usado por outro agendamento depois da falta. Não dá para desfazer.'
        : 'Não foi possível marcar. Tente de novo.')
      return
    }
    setPresenca(novo)
    onAtualizado()
  }

  async function handleCancel() {
    setCancelling(true)
    await supabase
      .from('appointments')
      .update({ status: 'cancelled', cancelled_by: 'barber' })
      .eq('id', appointment.id)
    onCancelled()
  }

  const isCancelled = appointment.status === 'cancelled'

  return (
    <ModalOverlay onClose={onClose}>
      <h2
        className="text-3xl mb-4 tracking-wide"
        style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
      >
        Detalhes do agendamento
      </h2>

      {isCancelled && (
        <div className="mb-4 rounded-lg px-3 py-2 text-xs text-center" style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)', border: '1px solid var(--color-error)' }}>
          <span className="font-bold">CANCELADO</span>
          <span className="font-normal ml-1">
            {appointment.cancelled_by === 'client'
              ? '— pelo cliente (app)'
              : appointment.cancelled_by === 'barber'
              ? `— pela equipe${appointment.barber?.name ? ` (${appointment.barber.name})` : ''}`
              : '— cancelado pela equipe'}
          </span>
        </div>
      )}

      {/* Client info with photo */}
      {(() => {
        const clientName = appointment.client?.name || appointment.client_name || null
        const avatarUrl = appointment.client?.avatar_url || null
        const initial = clientName?.charAt(0).toUpperCase() || '?'
        return (
          <div className="flex items-center gap-4 mb-5 pb-4" style={{ borderBottom: '1px solid var(--color-border)' }}>
            <div
              className="w-16 h-16 rounded-full overflow-hidden flex items-center justify-center text-xl font-bold flex-shrink-0"
              style={{ border: '2px solid var(--color-primary)', backgroundColor: 'var(--color-surface-2)', color: 'var(--color-accent)' }}
            >
              {avatarUrl ? (
                <Image src={avatarUrl} alt={clientName || 'Cliente'} width={64} height={64} className="rounded-full object-cover w-full h-full" />
              ) : initial}
            </div>
            <div className="min-w-0">
              <p className="text-lg font-semibold truncate" style={{ color: 'var(--color-text)' }}>
                {clientName || '(sem nome)'}
              </p>
              {appointment.client_phone && (
                <p className="text-sm" style={{ color: 'var(--color-gray)' }}>{appointment.client_phone}</p>
              )}
              <p className="text-xs mt-0.5" style={{ color: 'var(--color-gray)' }}>
                {appointment.created_by === 'barber' ? 'Agendado pela equipe' : 'Agendado pelo site'}
              </p>
            </div>
          </div>
        )
      })()}

      <div className="flex flex-col gap-3">
        <DetailRow label={business.staff_label} value={appointment.barber?.name || '—'} />
        <DetailRow label={appointment.servicos_descricao ? 'Serviços' : 'Serviço'} value={nomeDosServicos(appointment) || '—'} />
        <DetailRow label="Data" value={new Date(appointment.date + 'T12:00:00').toLocaleDateString('pt-BR')} />
        <DetailRow label="Horário" value={`${appointment.start_time.substring(0, 5)} — ${appointment.end_time.substring(0, 5)}`} />
        {(appointment.preco != null || appointment.service) && (
          <DetailRow label="Preço" value={formatPrice(Number(appointment.preco ?? appointment.service!.price))} highlight />
        )}
      </div>

      {!isCancelled && jaComecou && (
        <div className="mt-5">
          <div className="flex items-center justify-between rounded-xl px-4 py-3" style={{ backgroundColor: 'var(--color-surface-2)', border: `1px solid ${presenca === 'faltou' ? 'var(--color-error)' : 'var(--color-border)'}` }}>
            <span className="text-sm font-medium flex items-center gap-1.5" style={{ color: presenca === 'faltou' ? 'var(--color-error)' : 'var(--color-text)' }}>
              <MarcaPresenca presenca={presenca === 'faltou' ? 'faltou' : 'atendido'} decorativo />
              {presenca === 'faltou' ? 'Cliente faltou' : 'Atendido'}
            </span>
            {podeAlterar && (
              <button
                onClick={marcarFalta}
                disabled={marcando}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg disabled:opacity-60"
                style={presenca === 'faltou'
                  ? { color: 'var(--color-gray)', border: '1px solid var(--color-border)' }
                  : { color: 'var(--color-error)', border: '1px solid var(--color-error)' }}
              >
                {marcando ? '...' : presenca === 'faltou' ? 'Desfazer' : 'Marcar falta'}
              </button>
            )}
          </div>
          {erroPresenca && <p className="text-xs mt-2" style={{ color: 'var(--color-error)' }}>{erroPresenca}</p>}
        </div>
      )}

      <div className="flex gap-2 mt-5">
        <button onClick={onClose} className="flex-1 rounded-xl py-3 text-sm min-h-[48px]" style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
          Fechar
        </button>
        {!isCancelled && podeAlterar && (
          !confirmCancel ? (
            <button
              onClick={() => setConfirmCancel(true)}
              className="flex-1 rounded-xl py-3 text-sm font-semibold min-h-[48px]"
              style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)', border: '1px solid var(--color-error)' }}
            >
              Cancelar agendamento
            </button>
          ) : (
            <button
              onClick={handleCancel}
              disabled={cancelling}
              className="flex-1 rounded-xl py-3 text-sm font-semibold min-h-[48px] disabled:opacity-50"
              style={{ backgroundColor: 'var(--color-error)', color: 'var(--color-text)' }}
            >
              {cancelling ? 'Cancelando...' : 'Confirmar cancelamento'}
            </button>
          )
        )}
      </div>
      {!isCancelled && podeAlterar && !confirmCancel && (
        <button
          onClick={onRemarcar}
          className="w-full mt-2 rounded-xl py-3 text-sm font-semibold min-h-[48px]"
          style={{ border: '1px solid var(--color-primary)', color: 'var(--color-accent)' }}
        >
          Remarcar
        </button>
      )}
    </ModalOverlay>
  )
}

/* ---------- Shared Components ---------- */

const COR_ATENDIDO = '#16a34a'

/** ✓ atendido / ✗ faltou, ao lado do nome do cliente */
// Agendamento que segura o horário na agenda (falta e cancelado liberam para encaixe)
function ocupaHorario(a: Appointment) {
  return a.status === 'active' && !a.presenca
}

function MarcaPresenca({ presenca, pequeno, cor, decorativo }: { presenca?: 'atendido' | 'faltou' | null; pequeno?: boolean; cor?: string; decorativo?: boolean }) {
  if (!presenca) return null
  const t = pequeno ? 10 : 14
  const c = cor ?? (presenca === 'atendido' ? COR_ATENDIDO : 'var(--color-error)')
  return (
    <svg width={t} height={t} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 inline-block ml-0.5 align-[-1px]" role="img" aria-hidden={decorativo || undefined} aria-label={decorativo ? undefined : presenca === 'atendido' ? 'Atendido' : 'Faltou'}>
      {presenca === 'atendido' ? <path d="M20 6L9 17l-5-5" /> : <path d="M18 6L6 18M6 6l12 12" />}
    </svg>
  )
}

function ModalOverlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4" onClick={onClose}>
      <div className="absolute inset-0" style={{ backgroundColor: 'rgba(0,0,0,0.7)' }} />
      <div
        className="relative w-full max-w-md rounded-2xl p-6 max-h-[90vh] overflow-y-auto"
        style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} className="absolute top-4 right-4 p-1" style={{ color: 'var(--color-gray)' }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6L6 18M6 6l12 12"/></svg>
        </button>
        {children}
      </div>
    </div>
  )
}

function BarberColumnHeader({ name }: { name: string }) {
  return (
    <div
      className="text-lg font-bold tracking-wide py-2 px-1"
      style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-accent)' }}
    >
      {name}
    </div>
  )
}

function DetailRow({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm" style={{ color: 'var(--color-gray)' }}>{label}</span>
      <span className="text-sm font-medium" style={{ color: highlight ? 'var(--color-accent)' : 'var(--color-text)' }}>{value}</span>
    </div>
  )
}

function InputField({ label, value, onChange, type = 'text', required }: {
  label: string; value: string; onChange: (v: string) => void; type?: string; required?: boolean
}) {
  return (
    <div>
      <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>{label}</label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required={required}
        className="w-full rounded-xl px-4 py-3 text-sm outline-none min-h-[48px]"
        style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
      />
    </div>
  )
}

/* ---------- Helpers ---------- */

const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Até 5 clientes que batem com o que foi digitado (nome sem acento ou dígitos do telefone), a partir de 3 caracteres */
function sugerirClientes(clientes: ClienteResumo[], texto: string, escolhido: string | null): ClienteResumo[] {
  const busca = semAcento(texto.trim())
  if (escolhido || busca.length < 3) return []
  const digitos = busca.replace(/\D/g, '')
  return clientes
    .filter((c) => semAcento(c.nome).includes(busca) || (digitos.length >= 3 && c.fone.includes(digitos)))
    .sort((a, b) => b.atendimentos - a.atendimentos)
    .slice(0, 5)
}

function generateTimeSlots(schedule: BarberSchedule): string[] {
  const slots: string[] = []
  const [sh, sm] = schedule.start_time.split(':').map(Number)
  const [eh, em] = schedule.end_time.split(':').map(Number)
  const startMin = sh * 60 + sm
  const endMin = eh * 60 + em

  for (let m = startMin; m < endMin; m += schedule.slot_duration_minutes) {
    slots.push(`${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  }
  return slots
}

function generateHourSlots(): string[] {
  const slots: string[] = []
  for (let h = 8; h <= 20; h++) {
    slots.push(`${String(h).padStart(2, '0')}:00`)
    slots.push(`${String(h).padStart(2, '0')}:30`)
  }
  return slots
}
