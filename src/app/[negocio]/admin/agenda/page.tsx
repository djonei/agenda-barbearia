'use client'

import { useState, useEffect, useCallback } from 'react'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/client'
import { useBusiness } from '@/components/business-context'
import { formatDate, nowInSaoPaulo, formatPrice } from '@/lib/slots'
import { DAY_NAMES_SHORT, DAY_NAMES } from '@/lib/constants'
import type { Barber, Service, BarberSchedule, Appointment, BlockedSlot } from '@/lib/types'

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
  const [currentDate, setCurrentDate] = useState(formatDate(today))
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

    await fetchAppointments(currentDate, viewMode)
    setLoading(false)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const fetchAppointments = useCallback(async (date: string, mode: ViewMode) => {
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
        .select('*, service:services(*), barber:barbers!inner(*), client:clients(*)')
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

    setAppointments((aptsRes.data || []) as Appointment[])
    setBlockedSlots((blockedRes.data || []) as BlockedSlot[])
  }, [supabase, business.id])

  useEffect(() => { fetchData() }, [fetchData])

  useEffect(() => {
    fetchAppointments(currentDate, viewMode)
  }, [currentDate, viewMode, fetchAppointments])

  // Date nav
  function changeDate(days: number) {
    const d = new Date(currentDate + 'T12:00:00')
    d.setDate(d.getDate() + days)
    setCurrentDate(formatDate(d))
  }

  function goToday() {
    setCurrentDate(formatDate(nowInSaoPaulo()))
  }

  // Filtered barbers (um filtro salvo de outro negócio ou de alguém que saiu vale como "Todos")
  const filtroValido = filter !== 'all' && barbers.some((b) => b.slug === filter)
  const filteredBarbers = filtroValido ? barbers.filter((b) => b.slug === filter) : barbers
  // Cor fixa de cada profissional, para identificar os horários na visão Semana
  const corDo = (barberId: string) => CORES_EQUIPE[Math.max(0, barbers.findIndex((b) => b.id === barberId)) % CORES_EQUIPE.length]

  // Get display date label
  const dateObj = new Date(currentDate + 'T12:00:00')
  const dateLabel = dateObj.toLocaleDateString('pt-BR', {
    weekday: 'short', day: 'numeric', month: 'short',
  })

  return (
    <div className="px-4 py-4">
      <h1
        className="text-3xl mb-4 tracking-wide"
        style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
      >
        Agenda
      </h1>

      {/* Sticky date nav — sticks below mobile top bar (top-14) and at top on desktop */}
      <div
        className="sticky top-14 md:top-0 z-10 -mx-4 px-4 py-2 mb-3"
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
      {barbers.length > 1 && (
        <div className="flex items-center gap-2 mb-4 -mx-4 px-4 overflow-x-auto pb-1">
          <FilterButton label="Todos" active={!filtroValido} onClick={() => setFilter('all')} />
          {barbers.map((b) => (
            <FilterButton key={b.id} label={b.name} active={filter === b.slug} onClick={() => setFilter(b.slug!)} />
          ))}
        </div>
      )}

      {loading ? (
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
          onSlotClick={(barberId, time) => setManualBooking({ barberId, time, date: currentDate })}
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
          onClose={() => setManualBooking(null)}
          onSaved={() => {
            setManualBooking(null)
            fetchAppointments(currentDate, viewMode)
          }}
          onBlock={(barberId, date, time) => {
            setManualBooking(null)
            setBlockFrom({ barberId, date, time })
          }}
        />
      )}

      {/* Block slot modal (opened from free slot shortcut) */}
      {blockFrom && (
        <BlockFormModal
          barbers={barbers}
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
          onClose={() => setDetailAppointment(null)}
          onCancelled={() => {
            setDetailAppointment(null)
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
  onSlotClick,
  onAppointmentClick,
}: {
  date: string
  barbers: Barber[]
  schedules: BarberSchedule[]
  appointments: Appointment[]
  blockedSlots: BlockedSlot[]
  services: Service[]
  onSlotClick: (barberId: string, time: string) => void
  onAppointmentClick: (apt: Appointment) => void
}) {
  const dateObj = new Date(date + 'T12:00:00')
  const dow = dateObj.getDay()

  const nowSP = nowInSaoPaulo()
  const isToday = date === formatDate(nowSP)
  const currentTimeStr = `${String(nowSP.getHours()).padStart(2, '0')}:${String(nowSP.getMinutes()).padStart(2, '0')}`

  return (
    // Uma coluna por profissional, lado a lado. Com 3 ou mais, cada coluna tem largura mínima (180 px)
    // e a agenda desliza para o lado no celular; no computador cabem todas.
    <div className={barbers.length > 2 ? '-mx-4 px-4 overflow-x-auto pb-2' : ''}>
    <div
      className="grid gap-2 md:gap-4"
      style={{ gridTemplateColumns: `repeat(${barbers.length || 1}, minmax(${barbers.length > 2 ? '180px' : '0'}, 1fr))` }}
    >
      {barbers.map((barber) => {
        const schedule = schedules.find(
          (s) => s.barber_id === barber.id && s.day_of_week === dow && s.active
        )

        if (!schedule) {
          return (
            <div key={barber.id}>
              <BarberColumnHeader name={barber.name} />
              <div
                className="rounded-xl p-6 text-center text-sm mt-2"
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

        return (
          <div key={barber.id}>
            <BarberColumnHeader name={barber.name} />
            <div className="flex flex-col gap-1 mt-2">
              {slots.map((time) => {
                const apt = barberAppointments.find(
                  (a) => a.start_time.substring(0, 5) === time && a.status === 'active'
                )
                const spanningApt = !apt ? barberAppointments.find(
                  (a) => a.status === 'active' && time > a.start_time.substring(0, 5) && time < a.end_time.substring(0, 5)
                ) : undefined
                const cancelledApt = barberAppointments.find(
                  (a) => a.start_time.substring(0, 5) === time && a.status === 'cancelled'
                )
                const isBlocked = barberBlocked.some((b) => {
                  const bStart = b.start_time.substring(0, 5)
                  const bEnd = b.end_time.substring(0, 5)
                  return time >= bStart && time < bEnd
                })
                const isCurrentHour = time === currentSlotTime

                if (apt) {
                  return (
                    <button
                      key={time}
                      onClick={() => onAppointmentClick(apt)}
                      className="w-full text-left rounded-lg px-3 flex items-center justify-between gap-2 h-[44px] overflow-hidden transition-colors"
                      style={{
                        backgroundColor: isCurrentHour ? 'rgba(234,179,8,0.18)' : 'color-mix(in srgb, var(--color-primary) 20%, transparent)',
                        border: `1px solid ${isCurrentHour ? 'rgba(234,179,8,0.7)' : 'var(--color-primary)'}`,
                      }}
                    >
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono font-bold" style={{ color: 'var(--color-text)' }}>{time}</span>
                        <span className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>
                          {(apt.client?.name || apt.client_name || 'Cliente').split(' ')[0]}
                        </span>
                      </div>
                      <span className="text-[10px] text-right leading-tight" style={{ color: 'var(--color-gray)' }}>
                        {apt.service?.name}
                      </span>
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
                        {spanningApt.service?.name}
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
                      <span className="text-xs" style={{ color: 'var(--color-faint)' }}>Bloqueado</span>
                    </div>
                  )
                }

                if (cancelledApt) {
                  return (
                    <div
                      key={time}
                      className="w-full rounded-lg flex items-center min-h-[44px] overflow-hidden"
                      style={{ border: `1px solid ${isCurrentHour ? 'rgba(234,179,8,0.3)' : 'var(--color-error-bg)'}` }}
                    >
                      {/* Left: cancelled info — click to see details */}
                      <button
                        onClick={() => onAppointmentClick(cancelledApt)}
                        className="flex items-center gap-2 px-3 py-2.5 flex-1 min-w-0"
                        style={{ backgroundColor: isCurrentHour ? 'rgba(234,179,8,0.05)' : 'var(--color-error-bg)' }}
                      >
                        <span className="text-xs font-mono shrink-0" style={{ color: 'var(--color-faint)' }}>{time}</span>
                        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="var(--color-error)" strokeWidth="2.5" strokeLinecap="round" className="shrink-0">
                          <circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>
                        </svg>
                      </button>
                      {/* Divider */}
                      <div className="w-px self-stretch" style={{ backgroundColor: isCurrentHour ? 'rgba(234,179,8,0.3)' : 'var(--color-error-bg)' }} />
                      {/* Right: available slot — click to book */}
                      <button
                        onClick={() => onSlotClick(barber.id, time)}
                        className="px-3 py-2.5 text-xs font-medium shrink-0"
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
                    className="w-full text-left rounded-lg px-3 flex items-center gap-2 h-[44px] transition-colors"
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
                (a) => a.date === dayStr && a.status === 'active' && time > a.start_time.substring(0, 5) && time < a.end_time.substring(0, 5)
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
                      {(a.client?.name || a.client_name || a.service?.name || '').split(' ')[0]}
                    </span>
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
                      {(spanningAppt.client?.name || spanningAppt.client_name || spanningAppt.service?.name || '').split(' ')[0]}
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
                  style={{ border: '1px solid #1a1a1a' }}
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
  onClose,
  onSaved,
  onBlock,
}: {
  barberId: string
  date: string
  time: string
  services: Service[]
  barbers: Barber[]
  onClose: () => void
  onSaved: () => void
  onBlock: (barberId: string, date: string, time: string) => void
}) {
  const supabase = createClient()
  const barber = barbers.find((b) => b.id === barberId)
  const barberServices = services.filter((s) => s.barber_id === barberId)

  const [clientName, setClientName] = useState('')
  const [clientPhone, setClientPhone] = useState('')
  const [serviceId, setServiceId] = useState(barberServices[0]?.id || '')
  const [selectedTime, setSelectedTime] = useState(time)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSave() {
    if (!clientName.trim() || !serviceId) return
    setSaving(true)
    setError(null)

    const service = barberServices.find((s) => s.id === serviceId)
    if (!service) return

    const [h, m] = selectedTime.split(':').map(Number)
    const endMin = h * 60 + m + service.duration_minutes
    const endTime = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`

    const { error: insertError } = await supabase.from('appointments').insert({
      barber_id: barberId,
      client_id: null,
      client_name: clientName.trim(),
      client_phone: clientPhone.trim() || null,
      service_id: serviceId,
      date,
      start_time: selectedTime,
      end_time: endTime,
      status: 'active',
      created_by: 'barber',
    })

    if (insertError) {
      setError(
        insertError.code === '23P01'
          ? 'Esse horário já está ocupado. Escolha outro horário.'
          : 'Não foi possível salvar o agendamento. Tente de novo.'
      )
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
        <InputField label="Nome do cliente" value={clientName} onChange={setClientName} required />
        <InputField label="Telefone (opcional)" value={clientPhone} onChange={setClientPhone} />
        <div>
          <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Serviço</label>
          <select
            value={serviceId}
            onChange={(e) => setServiceId(e.target.value)}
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
        <InputField label="Horário" value={selectedTime} onChange={setSelectedTime} type="time" />
      </div>

      {error && (
        <div className="mt-3 rounded-lg px-3 py-2 text-xs" style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)' }}>
          {error}
        </div>
      )}

      <div className="flex gap-2 mt-5">
        <button onClick={onClose} className="flex-1 rounded-xl py-3 text-sm min-h-[48px]" style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
          Cancelar
        </button>
        <button
          onClick={handleSave}
          disabled={saving || !clientName.trim()}
          className="flex-1 rounded-xl py-3 text-sm font-semibold min-h-[48px] disabled:opacity-50"
          style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
        >
          {saving ? 'Salvando...' : 'Salvar'}
        </button>
      </div>

      <div className="mt-2">
        <button
          onClick={() => onBlock(barberId, date, selectedTime)}
          className="w-full rounded-xl py-2.5 text-sm font-medium min-h-[44px] transition-colors"
          style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
        >
          Bloquear este horário
        </button>
      </div>
    </ModalOverlay>
  )
}

/* ---------- Appointment Detail Modal ---------- */

function AppointmentDetailModal({
  appointment,
  onClose,
  onCancelled,
}: {
  appointment: Appointment
  onClose: () => void
  onCancelled: () => void
}) {
  const supabase = createClient()
  const business = useBusiness()
  const [cancelling, setCancelling] = useState(false)
  const [confirmCancel, setConfirmCancel] = useState(false)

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
        <DetailRow label="Serviço" value={appointment.service?.name || '—'} />
        <DetailRow label="Data" value={new Date(appointment.date + 'T12:00:00').toLocaleDateString('pt-BR')} />
        <DetailRow label="Horário" value={`${appointment.start_time.substring(0, 5)} — ${appointment.end_time.substring(0, 5)}`} />
        {appointment.service && <DetailRow label="Preço" value={formatPrice(appointment.service.price)} highlight />}
      </div>

      <div className="flex gap-2 mt-5">
        <button onClick={onClose} className="flex-1 rounded-xl py-3 text-sm min-h-[48px]" style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
          Fechar
        </button>
        {!isCancelled && (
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
    </ModalOverlay>
  )
}

/* ---------- Shared Components ---------- */

/* ---------- Block Form Modal ---------- */

function BlockFormModal({
  barbers,
  defaultBarberId,
  defaultDate,
  defaultStartTime,
  onClose,
  onSaved,
}: {
  barbers: Barber[]
  defaultBarberId: string | null
  defaultDate?: string
  defaultStartTime?: string
  onClose: () => void
  onSaved: () => void
}) {
  const supabase = createClient()
  const business = useBusiness()
  const [selectedBarber, setSelectedBarber] = useState<string>(defaultBarberId ?? (barbers[0]?.id ?? 'all'))
  const [dateStart, setDateStart] = useState(defaultDate ?? '')
  const [dateEnd, setDateEnd] = useState('')
  const [allDay, setAllDay] = useState(false)

  function addMinutes(time: string, mins: number): string {
    const [h, m] = time.split(':').map(Number)
    const total = h * 60 + m + mins
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
  }

  const [startTime, setStartTime] = useState(defaultStartTime ?? '12:00')
  const [endTime, setEndTime] = useState(defaultStartTime ? addMinutes(defaultStartTime, 30) : '13:00')
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function getDatesInRange(start: string, end: string): string[] {
    const dates: string[] = []
    const cur = new Date(start + 'T12:00:00')
    const last = new Date(end + 'T12:00:00')
    while (cur <= last) {
      dates.push(formatDate(cur))
      cur.setDate(cur.getDate() + 1)
    }
    return dates
  }

  async function handleSave() {
    if (!dateStart) return
    setSaving(true)
    setError(null)
    const targetIds = selectedBarber === 'all' ? barbers.map((b) => b.id) : [selectedBarber]
    const dates = dateEnd && dateEnd >= dateStart ? getDatesInRange(dateStart, dateEnd) : [dateStart]
    const inserts = targetIds.flatMap((bid) =>
      dates.map((d) => ({
        barber_id: bid,
        date: d,
        all_day: allDay,
        start_time: allDay ? '00:00' : startTime,
        end_time: allDay ? '23:59' : endTime,
        reason: reason.trim() || null,
      }))
    )
    const { error: dbError } = await supabase.from('blocked_slots').insert(inserts)
    if (dbError) { setError('Erro ao salvar bloqueio.'); setSaving(false); return }
    onSaved()
  }

  return (
    <ModalOverlay onClose={onClose}>
      <h2
        className="text-3xl mb-5 tracking-wide"
        style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
      >
        Novo bloqueio
      </h2>

      <div className="flex flex-col gap-3">
        <div>
          <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>{business.staff_label}</label>
          <div className="flex flex-wrap gap-2">
            {barbers.map((b) => (
              <button key={b.id} type="button" onClick={() => setSelectedBarber(b.id)}
                className="px-3 py-2 rounded-xl text-xs font-semibold min-h-[40px]"
                style={{
                  backgroundColor: selectedBarber === b.id ? 'var(--color-primary)' : 'transparent',
                  color: selectedBarber === b.id ? 'var(--color-on-primary)' : 'var(--color-gray)',
                  border: `1px solid ${selectedBarber === b.id ? 'var(--color-primary)' : 'var(--color-border)'}`,
                }}>
                {b.name}
              </button>
            ))}
            <button type="button" onClick={() => setSelectedBarber('all')}
              className="px-3 py-2 rounded-xl text-xs font-semibold min-h-[40px]"
              style={{
                backgroundColor: selectedBarber === 'all' ? 'var(--color-primary)' : 'transparent',
                color: selectedBarber === 'all' ? 'var(--color-on-primary)' : 'var(--color-gray)',
                border: `1px solid ${selectedBarber === 'all' ? 'var(--color-primary)' : 'var(--color-border)'}`,
              }}>
              Todos
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Data inicial</label>
            <input type="date" value={dateStart} onChange={(e) => setDateStart(e.target.value)}
              className="w-full rounded-xl px-4 py-3 text-sm outline-none min-h-[48px]"
              style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }} />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>
              Data final <span style={{ fontWeight: 400 }}>(opcional)</span>
            </label>
            <input type="date" value={dateEnd} min={dateStart} onChange={(e) => setDateEnd(e.target.value)}
              className="w-full rounded-xl px-4 py-3 text-sm outline-none min-h-[48px]"
              style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }} />
          </div>
        </div>

        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} className="w-4 h-4" />
          <span className="text-sm" style={{ color: 'var(--color-text)' }}>Dia inteiro</span>
        </label>

        {!allDay && (
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Início" value={startTime} onChange={setStartTime} type="time" />
            <InputField label="Fim" value={endTime} onChange={setEndTime} type="time" />
          </div>
        )}

        <InputField label="Motivo (opcional)" value={reason} onChange={setReason} />
      </div>

      {error && (
        <div className="mt-3 rounded-lg px-3 py-2 text-xs" style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)' }}>
          {error}
        </div>
      )}

      <div className="flex gap-2 mt-5">
        <button onClick={onClose} className="flex-1 rounded-xl py-3 text-sm min-h-[48px]"
          style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
          Cancelar
        </button>
        <button onClick={handleSave} disabled={saving || !dateStart}
          className="flex-1 rounded-xl py-3 text-sm font-semibold min-h-[48px] disabled:opacity-50"
          style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}>
          {saving ? 'Salvando...' : 'Salvar'}
        </button>
      </div>
    </ModalOverlay>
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
