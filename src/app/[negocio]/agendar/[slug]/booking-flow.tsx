'use client'

import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { calculateAvailableSlots, formatPrice, formatDateDisplay, formatDate, nowInSaoPaulo, getDaysWithSchedule } from '@/lib/slots'
import { MONTH_NAMES, DAY_NAMES_SHORT } from '@/lib/constants'
import type { Barber, Service, BarberSchedule, Appointment, BlockedSlot, TimeSlot } from '@/lib/types'
import { useBusiness, useTenantHref } from '@/components/business-context'

type Step = 1 | 2 | 3 | 4

/** Um profissional que faz o serviço escolhido, para o modo "qualquer profissional" */
export interface OpcaoProfissional {
  barber: Barber
  service: Service
  schedules: BarberSchedule[]
}

interface Props {
  barber: Barber
  services: Service[]
  schedules: BarberSchedule[]
  /** Modo "qualquer profissional": o serviço já está escolhido e o horário vem de todos que o fazem */
  qualquer?: OpcaoProfissional[]
}

type Faixa = { start_time: string; end_time: string }

export default function BookingFlow({ barber: barberBase, services, schedules: schedulesBase, qualquer }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const supabase = createClient()
  const business = useBusiness()
  const href = useTenantHref()
  const isDemo = business.status === 'demo'
  const allowGuest = business.booking_guest
  const allowAccount = business.booking_account
  const [done, setDone] = useState(false)
  // Link do cliente para ver, remarcar ou cancelar (devolvido pelo agendamento sem login)
  const [tokenCliente, setTokenCliente] = useState<string | null>(null)
  const contatoNegocio = linkWhatsappNegocio(business.whatsapp || business.phone)

  const modoQualquer = !!qualquer?.length
  // No modo "qualquer", o profissional é definido ao escolher o horário
  const [escolhido, setEscolhido] = useState<OpcaoProfissional | null>(null)
  const barber = escolhido?.barber ?? barberBase
  const schedules = useMemo(() => (qualquer?.length ? qualquer.flatMap((o) => o.schedules) : schedulesBase), [qualquer, schedulesBase])
  const opcoesPorHora = useRef<Map<string, { opcao: OpcaoProfissional; ocupados: number }[]>>(new Map())

  const storageKey = `booking_pending_${barber.id}`

  const [step, setStep] = useState<Step>(modoQualquer ? 2 : 1)
  const [selectedService, setSelectedService] = useState<Service | null>(modoQualquer ? qualquer![0].service : null)
  // Outros serviços feitos na mesma visita (só com o profissional já escolhido)
  const [extras, setExtras] = useState<Service[]>([])
  const escolhidos = selectedService ? [selectedService, ...extras] : []
  const duracaoTotal = escolhidos.reduce((t, s) => t + s.duration_minutes, 0)
  const precoTotal = escolhidos.reduce((t, s) => t + Number(s.price), 0)
  const intervaloTotal = Math.max(0, ...escolhidos.map((s) => s.intervalo_minutos ?? 0))
  const nomeServicos = escolhidos.map((s) => s.name).join(' + ')
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [selectedTime, setSelectedTime] = useState<string | null>(null)
  const [pendingRestore, setPendingRestore] = useState(false)

  // Preselect service from ?service= query param
  useEffect(() => {
    const serviceId = searchParams.get('service')
    if (!serviceId || modoQualquer) return
    const svc = services.find((s) => s.id === serviceId)
    if (svc) {
      setSelectedService(svc)
      setStep(2)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Restore pending booking from sessionStorage (after login redirect)
  useEffect(() => {
    if (typeof window === 'undefined' || modoQualquer) return
    const raw = sessionStorage.getItem(storageKey)
    if (!raw) return
    try {
      const data = JSON.parse(raw) as { serviceId: string; extraIds?: string[]; date: string; time: string }
      const svc = services.find((s) => s.id === data.serviceId)
      if (svc && data.date && data.time) {
        setSelectedService(svc)
        setExtras((data.extraIds ?? []).map((id) => services.find((s) => s.id === id)).filter((s): s is Service => !!s))
        setSelectedDate(data.date)
        setSelectedTime(data.time)
        setStep(4)
        setPendingRestore(true)
      }
    } catch {}
  }, [storageKey, services]) // eslint-disable-line react-hooks/exhaustive-deps

  // Calendar state
  const now = nowInSaoPaulo()
  const [calMonth, setCalMonth] = useState(now.getMonth())
  const [calYear, setCalYear] = useState(now.getFullYear())

  // Slots state
  const [slots, setSlots] = useState<TimeSlot[]>([])
  const [loadingSlots, setLoadingSlots] = useState(false)

  // Confirm state
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Auth state
  const [userId, setUserId] = useState<string | null>(null)
  const [checkingAuth, setCheckingAuth] = useState(true)

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setUserId(data.user?.id || null)
      setCheckingAuth(false)
    })
  }, [supabase.auth])

  // Days with schedule for calendar
  const scheduledDays = getDaysWithSchedule(calYear, calMonth, schedules)

  // Max date
  const maxDate = new Date(now)
  maxDate.setDate(maxDate.getDate() + business.janela_dias)

  // Fetch slots when date changes
  const fetchSlots = useCallback(async () => {
    if (!selectedDate || !selectedService) return

    setLoadingSlots(true)
    const dateObj = new Date(selectedDate + 'T12:00:00')
    const dow = dateObj.getDay()

    if (modoQualquer) {
      // Junta os horários livres de todos que fazem o serviço (cada um com a própria duração)
      const porHora = new Map<string, { opcao: OpcaoProfissional; ocupados: number }[]>()
      await Promise.all(qualquer!.map(async (opcao) => {
        const sched = opcao.schedules.find((x) => x.day_of_week === dow && x.active) || null
        if (!sched) return
        const [busy, bloq] = await Promise.all([
          supabase.rpc('get_busy_ranges', { p_barber: opcao.barber.id, p_date: selectedDate }),
          supabase.rpc('get_blocked_ranges', { p_barber: opcao.barber.id, p_date: selectedDate }),
        ])
        const ocupados = ((busy.data || []) as Faixa[]).map((r) => ({ ...r, status: 'active' }) as Appointment)
        const livres = calculateAvailableSlots(selectedDate, sched, ocupados, (bloq.data || []) as BlockedSlot[], opcao.service.duration_minutes, false, business.antecedencia_minutos, opcao.service.intervalo_minutos ?? 0)
        for (const sl of livres) {
          if (!sl.available) continue
          porHora.set(sl.time, [...(porHora.get(sl.time) || []), { opcao, ocupados: ocupados.length }])
        }
      }))
      opcoesPorHora.current = porHora
      setSlots([...porHora.keys()].sort().map((time) => ({ time, available: true })))
      setLoadingSlots(false)
      return
    }

    const schedule = schedules.find((s) => s.day_of_week === dow && s.active) || null

    // Horários ocupados (sem dados de outros clientes)
    const { data: busy } = await supabase.rpc('get_busy_ranges', { p_barber: barber.id, p_date: selectedDate })
    const appointments = ((busy || []) as { start_time: string; end_time: string }[]).map(
      (r) => ({ start_time: r.start_time, end_time: r.end_time, status: 'active' }) as Appointment
    )

    // Ausências do dia: só os horários (o motivo fica restrito à equipe)
    const { data: blockedRanges } = await supabase.rpc('get_blocked_ranges', { p_barber: barber.id, p_date: selectedDate })
    const blocked = ((blockedRanges || []) as { start_time: string; end_time: string }[]).map(
      (r) => ({ start_time: r.start_time, end_time: r.end_time }) as BlockedSlot
    )

    const available = calculateAvailableSlots(
      selectedDate,
      schedule,
      (appointments || []) as Appointment[],
      (blocked || []) as BlockedSlot[],
      duracaoTotal,
      false,
      business.antecedencia_minutos,
      intervaloTotal
    )

    setSlots(available)
    setLoadingSlots(false)
  }, [selectedDate, selectedService, extras, barber.id, schedules, supabase]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (selectedDate && selectedService) fetchSlots()
  }, [selectedDate, selectedService, fetchSlots])

  // Step handlers
  function selectService(service: Service) {
    setSelectedService(service)
    setExtras([])
    setSelectedDate(null)
    setSelectedTime(null)
    setStep(2)
  }

  function selectDate(dateStr: string) {
    setSelectedDate(dateStr)
    setSelectedTime(null)
    setStep(3)
  }

  function selectTime(time: string) {
    if (modoQualquer) {
      // Quem tiver a agenda mais livre no dia atende (empate: alterna conforme o horário)
      const opcoes = opcoesPorHora.current.get(time) || []
      if (!opcoes.length) return
      const menor = Math.min(...opcoes.map((o) => o.ocupados))
      const empatados = opcoes.filter((o) => o.ocupados === menor)
      const [hh, mm] = time.split(':').map(Number)
      const sorteado = empatados[((hh * 60 + mm) / 30 | 0) % empatados.length].opcao
      setEscolhido(sorteado)
      setSelectedService(sorteado.service)
    }
    setSelectedTime(time)
    setStep(4)
  }

  function goToStep(s: Step) {
    if (modoQualquer && s === 1) {
      router.push(href(`/agendar?servico=${qualquer![0].service.catalogo_id}`))
      return
    }
    if (modoQualquer && s < step && s <= 3) {
      setEscolhido(null)
      setSelectedService(qualquer![0].service)
    }
    if (s < step) {
      if (s <= 1) { setSelectedService(null); setExtras([]); setSelectedDate(null); setSelectedTime(null) }
      if (s <= 2) { setSelectedDate(null); setSelectedTime(null) }
      if (s <= 3) { setSelectedTime(null) }
      setStep(s)
    }
  }

  const loginHref = href(`/login?next=${encodeURIComponent(href(`/agendar/${barber.slug}`))}`)

  function guardarPendente() {
    if (selectedService && selectedDate && selectedTime) {
      sessionStorage.setItem(storageKey, JSON.stringify({
        serviceId: selectedService.id,
        extraIds: extras.map((e) => e.id),
        date: selectedDate,
        time: selectedTime,
      }))
    }
  }

  async function confirmGuest(nome: string, telefone: string) {
    if (!selectedService || !selectedDate || !selectedTime) return
    if (isDemo) {
      // Demonstração: simula a confirmação sem gravar nada
      setDone(true)
      return
    }
    setConfirming(true)
    setError(null)
    const { data: token, error: rpcError } = await supabase.rpc('book_as_guest', {
      p_barber: barber.id,
      p_service: selectedService.id,
      p_date: selectedDate,
      p_start: selectedTime,
      p_name: nome,
      p_phone: telefone,
      p_extras: extras.map((e) => e.id),
    })
    setConfirming(false)
    if (rpcError) {
      const motivo = rpcError.code === '23P01' ? 'horario_ocupado' : rpcError.message
      setError(mensagemErroVisitante(motivo, business.name))
      if (motivo === 'horario_ocupado' || motivo === 'horario_invalido') fetchSlots()
      return
    }
    sessionStorage.removeItem(storageKey)
    if (typeof token === 'string') setTokenCliente(token)
    setDone(true)
  }

  async function confirmBooking() {
    if (isDemo) {
      setDone(true)
      return
    }
    if (!selectedService || !selectedDate || !selectedTime || !userId) return

    setConfirming(true)
    setError(null)

    // Calculate end time
    const [h, m] = selectedTime.split(':').map(Number)
    const endMinutes = h * 60 + m + duracaoTotal
    const endH = Math.floor(endMinutes / 60)
    const endM = endMinutes % 60
    const endTime = `${String(endH).padStart(2, '0')}:${String(endM).padStart(2, '0')}`

    const { error: insertError } = await supabase.from('appointments').insert({
      barber_id: barber.id,
      client_id: userId,
      service_id: selectedService.id,
      extras: extras.map((e) => e.id),
      date: selectedDate,
      start_time: selectedTime,
      end_time: endTime,
      status: 'active',
      created_by: 'client',
    })

    if (insertError) {
      // 23P01: outro agendamento no mesmo horário; horario_ocupado/horario_invalido: o banco recusou (ausência, expediente, antecedência)
      const indisponivel = insertError.code === '23P01' || /horario_(ocupado|invalido)/.test(insertError.message ?? '')
      setError(
        insertError.code === '23P01'
          ? 'Esse horário acabou de ser reservado por outra pessoa. Escolha outro horário.'
          : indisponivel
            ? 'Esse horário não está mais disponível. Escolha outro horário.'
            : 'Erro ao confirmar agendamento. Tente novamente.'
      )
      if (indisponivel) fetchSlots()
      setConfirming(false)
      return
    }

    sessionStorage.removeItem(storageKey)
    router.push(href('/meus-agendamentos?sucesso=1'))
  }

  // Auto-confirm after login redirect
  useEffect(() => {
    if (pendingRestore && allowAccount && userId && !confirming && selectedService && selectedDate && selectedTime) {
      setPendingRestore(false)
      confirmBooking()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingRestore, userId])

  // Calendar navigation limits
  const canPrevMonth = calYear > now.getFullYear() || calMonth > now.getMonth()
  const canNextMonth =
    new Date(calYear, calMonth + 1, 1) <= new Date(maxDate.getFullYear(), maxDate.getMonth() + 1, 1)

  return (
    <main className="min-h-dvh">
      {/* Header */}
      <header
        className="sticky top-[var(--faixa-demo,0px)] z-10 px-4 py-3 flex items-center gap-3"
        style={{ backgroundColor: 'var(--color-surface)', borderBottom: '1px solid var(--color-border)' }}
      >
        <Link href={href()} className="p-2 -ml-2" style={{ color: 'var(--color-gray)' }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M15 18l-6-6 6-6" />
          </svg>
        </Link>
        <div
          className="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold overflow-hidden flex-shrink-0"
          style={{ border: '2px solid var(--color-primary)', backgroundColor: 'var(--color-surface-2)', color: 'var(--color-accent)' }}
        >
          {modoQualquer && !escolhido ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          ) : barber.avatar_url ? (
            <Image src={barber.avatar_url} alt={barber.name} width={40} height={40} className="rounded-full object-cover w-full h-full" />
          ) : (
            barber.name.charAt(0)
          )}
        </div>
        <div>
          <p className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
            {modoQualquer && !escolhido ? `Qualquer ${business.staff_label.toLowerCase()}` : barber.name}
          </p>
          <p className="text-xs" style={{ color: 'var(--color-gray)' }}>{business.name}</p>
        </div>
      </header>

      {/* Step indicator */}
      <div className="px-4 py-4 max-w-lg mx-auto">
        <div className="flex items-start">
          {(['Serviço', 'Data', 'Horário', 'Confirmar'] as const).map((label, idx) => {
            const s = idx + 1
            return (
              <div key={s} className="flex items-start flex-1 last:flex-none">
                <div className="flex flex-col items-center">
                  <button
                    onClick={() => goToStep(s as Step)}
                    disabled={s > step}
                    className="w-8 h-8 rounded-full text-xs font-bold flex items-center justify-center transition-colors flex-shrink-0"
                    style={{
                      backgroundColor: s <= step ? 'var(--color-primary)' : 'var(--color-surface-2)',
                      color: s <= step ? 'var(--color-on-primary)' : 'var(--color-gray)',
                      cursor: s < step ? 'pointer' : s === step ? 'default' : 'not-allowed',
                    }}
                  >
                    {s < step ? (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 6L9 17l-5-5" />
                      </svg>
                    ) : (
                      s
                    )}
                  </button>
                  <span className="text-[10px] mt-1 text-center" style={{ color: s <= step ? 'var(--color-accent)' : 'var(--color-gray)' }}>
                    {label}
                  </span>
                </div>
                {idx < 3 && (
                  <div className="flex-1 h-0.5 mt-4 mx-1" style={{ backgroundColor: s < step ? 'var(--color-primary)' : 'var(--color-border)' }} />
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Content */}
      <div className="px-4 pb-12 max-w-lg mx-auto">

        {/* Step 1: Service */}
        {step === 1 && (
          <div>
            <h2
              className="text-3xl mb-4 tracking-wide"
              style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
            >
              Escolha o serviço
            </h2>
            <div className="flex flex-col gap-3">
              {services.map((service) => (
                <button
                  key={service.id}
                  onClick={() => selectService(service)}
                  className="w-full text-left rounded-xl p-4 transition-all hover:scale-[1.01]"
                  style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-semibold" style={{ color: 'var(--color-text)' }}>
                      {service.name}
                    </span>
                    <span className="font-bold" style={{ color: 'var(--color-accent)' }}>
                      {formatPrice(service.price)}
                    </span>
                  </div>
                  <span className="text-xs" style={{ color: 'var(--color-gray)' }}>
                    {service.duration_minutes} minutos
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Step 2: Date */}
        {step === 2 && selectedService && (
          <div>
            <h2
              className="text-3xl mb-1 tracking-wide"
              style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
            >
              Escolha a data
            </h2>
            <p className="text-xs mb-4" style={{ color: 'var(--color-gray)' }}>
              {nomeServicos} — {modoQualquer ? faixaPreco(qualquer!) : `${formatPrice(precoTotal)} · ${duracaoTotal} min`}
            </p>

            {!modoQualquer && services.length > 1 && (
              <AdicionarServicos
                principal={selectedService}
                services={services}
                extras={extras}
                onChange={setExtras}
              />
            )}

            {/* Calendar */}
            <div
              className="rounded-xl p-4"
              style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            >
              {/* Month nav */}
              <div className="flex items-center justify-between mb-4">
                <button
                  onClick={() => {
                    if (calMonth === 0) { setCalMonth(11); setCalYear(calYear - 1) }
                    else setCalMonth(calMonth - 1)
                  }}
                  disabled={!canPrevMonth}
                  className="p-2 disabled:opacity-30"
                  style={{ color: 'var(--color-text)' }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6"/></svg>
                </button>
                <span className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
                  {MONTH_NAMES[calMonth]} {calYear}
                </span>
                <button
                  onClick={() => {
                    if (calMonth === 11) { setCalMonth(0); setCalYear(calYear + 1) }
                    else setCalMonth(calMonth + 1)
                  }}
                  disabled={!canNextMonth}
                  className="p-2 disabled:opacity-30"
                  style={{ color: 'var(--color-text)' }}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 18l6-6-6-6"/></svg>
                </button>
              </div>

              {/* Day labels */}
              <div className="grid grid-cols-7 mb-2">
                {DAY_NAMES_SHORT.map((d) => (
                  <div key={d} className="text-center text-[10px] font-medium py-1" style={{ color: 'var(--color-gray)' }}>
                    {d}
                  </div>
                ))}
              </div>

              {/* Days grid */}
              <CalendarGrid
                year={calYear}
                month={calMonth}
                scheduledDays={scheduledDays}
                today={formatDate(now)}
                maxDate={formatDate(maxDate)}
                selectedDate={selectedDate}
                onSelectDate={selectDate}
              />
            </div>
          </div>
        )}

        {/* Step 3: Time */}
        {step === 3 && selectedService && selectedDate && (
          <div>
            <h2
              className="text-3xl mb-1 tracking-wide"
              style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
            >
              Escolha o horário
            </h2>
            <p className="text-xs mb-4" style={{ color: 'var(--color-gray)' }}>
              {nomeServicos} — {formatDateDisplay(selectedDate)}
            </p>

            {loadingSlots ? (
              <div className="flex items-center justify-center py-16">
                <span className="inline-block w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
              </div>
            ) : slots.filter(s => s.available).length === 0 ? (
              <div
                className="rounded-xl p-6 text-center text-sm"
                style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
              >
                Nenhum horário disponível nesta data. Escolha outra data.
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {slots.map((slot) => (
                  <button
                    key={slot.time}
                    onClick={() => slot.available && selectTime(slot.time)}
                    disabled={!slot.available}
                    className="py-3 rounded-xl text-sm font-medium transition-all min-h-[48px]"
                    style={{
                      backgroundColor: selectedTime === slot.time
                        ? 'var(--color-primary)'
                        : slot.available
                          ? 'var(--color-surface)'
                          : 'var(--color-surface-3)',
                      border: `1px solid ${slot.available ? 'var(--color-primary)' : 'var(--color-border)'}`,
                      color: selectedTime === slot.time ? 'var(--color-on-primary)' : slot.available ? 'var(--color-text)' : 'var(--color-faint)',
                      cursor: slot.available ? 'pointer' : 'not-allowed',
                      opacity: slot.available ? 1 : 0.4,
                    }}
                  >
                    {slot.time}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Step 4: Confirm */}
        {step === 4 && selectedService && selectedDate && selectedTime && (
          <div>
            <h2
              className="text-3xl mb-4 tracking-wide"
              style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
            >
              Confirme seu agendamento
            </h2>

            <div
              className="rounded-xl p-5 flex flex-col gap-4"
              style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            >
              <SummaryRow label={business.staff_label} value={modoQualquer ? `${barber.name} (tem o horário livre)` : barber.name} />
              <SummaryRow label={extras.length ? 'Serviços' : 'Serviço'} value={nomeServicos} />
              <SummaryRow label="Data" value={formatDateDisplay(selectedDate)} />
              <SummaryRow label="Horário" value={selectedTime} />
              <SummaryRow label="Duração" value={`${duracaoTotal} min`} />
              <div className="h-px" style={{ backgroundColor: 'var(--color-border)' }} />
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium" style={{ color: 'var(--color-gray)' }}>Total</span>
                <span className="text-xl font-bold" style={{ color: 'var(--color-accent)' }}>
                  {formatPrice(precoTotal)}
                </span>
              </div>
            </div>

            {error && (
              <div
                className="mt-4 rounded-lg px-4 py-3 text-sm"
                style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)', border: '1px solid var(--color-error)' }}
              >
                {error}
              </div>
            )}

            {done ? (
              <div
                className="mt-6 rounded-xl p-5 text-center"
                style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-primary)' }}
              >
                <p className="text-lg font-semibold mb-1" style={{ color: 'var(--color-text)' }}>Agendamento confirmado!</p>
                {isDemo ? (
                  <p className="text-sm" style={{ color: 'var(--color-gray)' }}>
                    É assim que seu cliente vai agendar. Nesta demonstração nada foi gravado.
                  </p>
                ) : (
                  <>
                    <p className="text-sm" style={{ color: 'var(--color-gray)' }}>
                      Te esperamos {formatDateDisplay(selectedDate).toLowerCase()}, às {selectedTime}.
                    </p>
                    {tokenCliente && (
                      <div className="mt-4 flex flex-col gap-2">
                        <Link
                          href={href(`/meu-horario/${tokenCliente}`)}
                          className="block rounded-xl py-3 text-sm font-semibold"
                          style={{ border: '1px solid var(--color-primary)', color: 'var(--color-accent)' }}
                        >
                          Salvar na agenda, remarcar ou cancelar
                        </Link>
                        <p className="text-xs" style={{ color: 'var(--color-gray)' }}>
                          Salve esse link: é por ele que você remarca ou cancela.
                        </p>
                      </div>
                    )}
                    <p className="text-sm mt-3" style={{ color: 'var(--color-gray)' }}>
                      {tokenCliente ? 'Dúvidas?' : 'Precisa remarcar ou cancelar?'}{' '}
                      {contatoNegocio ? (
                        <a href={contatoNegocio} className="font-semibold underline" style={{ color: 'var(--color-accent)' }}>
                          Fale com a {business.name}
                        </a>
                      ) : (
                        <>Fale com a {business.name}.</>
                      )}
                    </p>
                  </>
                )}
                <Link
                  href={href()}
                  className="inline-block mt-4 rounded-xl px-5 py-2.5 text-sm font-semibold"
                  style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
                >
                  Voltar ao início
                </Link>
              </div>
            ) : allowAccount && checkingAuth && !isDemo ? (
              <div className="mt-6 flex justify-center">
                <span className="inline-block w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
              </div>
            ) : allowAccount && userId && !isDemo ? (
              <button
                onClick={confirmBooking}
                disabled={confirming}
                className="w-full mt-6 rounded-xl py-3 text-sm font-semibold transition-colors min-h-[48px] disabled:opacity-60"
                style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
              >
                {confirming ? (
                  <span className="inline-flex items-center gap-2">
                    <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                    Confirmando...
                  </span>
                ) : (
                  'Confirmar agendamento'
                )}
              </button>
            ) : allowGuest ? (
              <GuestForm
                storageKey={`cliente_${business.slug}`}
                confirming={confirming}
                onSubmit={confirmGuest}
                loginLink={allowAccount && !isDemo ? (
                  <Link
                    href={loginHref}
                    onClick={guardarPendente}
                    className="font-semibold underline"
                    style={{ color: 'var(--color-accent)' }}
                  >
                    Entrar com a sua conta
                  </Link>
                ) : null}
              />
            ) : isDemo ? (
              <button
                onClick={() => setDone(true)}
                className="w-full mt-6 rounded-xl py-3 text-sm font-semibold transition-colors min-h-[48px]"
                style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
              >
                Confirmar agendamento
              </button>
            ) : (
              <div className="mt-6">
                <p className="text-sm text-center mb-3" style={{ color: 'var(--color-gray)' }}>
                  Entre com a sua conta para confirmar o agendamento.
                </p>
                <Link
                  href={loginHref}
                  onClick={guardarPendente}
                  className="block w-full text-center rounded-xl py-3 text-sm font-semibold min-h-[48px] leading-[48px]"
                  style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
                >
                  Entrar para confirmar
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  )
}

/* ---------- Sub-components ---------- */

const MAX_EXTRAS = 4

/** "Quer fazer mais alguma coisa?": junta outros serviços do mesmo profissional na mesma visita */
function AdicionarServicos({
  principal,
  services,
  extras,
  onChange,
}: {
  principal: Service
  services: Service[]
  extras: Service[]
  onChange: (extras: Service[]) => void
}) {
  const [aberto, setAberto] = useState(extras.length > 0)
  const outros = services.filter((s) => s.id !== principal.id)
  const marcado = (id: string) => extras.some((e) => e.id === id)

  function alternar(s: Service) {
    if (marcado(s.id)) onChange(extras.filter((e) => e.id !== s.id))
    else if (extras.length < MAX_EXTRAS) onChange([...extras, s])
  }

  if (!aberto) {
    return (
      <button
        onClick={() => setAberto(true)}
        className="mb-4 w-full rounded-xl px-4 py-3 text-sm font-medium flex items-center gap-2"
        style={{ border: '1px dashed var(--color-border)', color: 'var(--color-accent)' }}
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
        Adicionar outro serviço
      </button>
    )
  }

  return (
    <div className="mb-4 rounded-xl p-3" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
      <p className="text-xs font-medium mb-2 px-1" style={{ color: 'var(--color-gray)' }}>Fazer junto, na mesma visita:</p>
      <div className="flex flex-col gap-1">
        {outros.map((s) => {
          const ativo = marcado(s.id)
          const bloqueado = !ativo && extras.length >= MAX_EXTRAS
          return (
            <button
              key={s.id}
              onClick={() => alternar(s)}
              disabled={bloqueado}
              aria-pressed={ativo}
              className="flex items-center gap-3 rounded-lg px-2 py-2 text-left disabled:opacity-40"
              style={{ backgroundColor: ativo ? 'var(--color-surface-2)' : 'transparent' }}
            >
              <span
                className="w-5 h-5 rounded flex items-center justify-center flex-shrink-0"
                style={{
                  border: `1.5px solid ${ativo ? 'var(--color-primary)' : 'var(--color-border)'}`,
                  backgroundColor: ativo ? 'var(--color-primary)' : 'transparent',
                  color: 'var(--color-on-primary)',
                }}
              >
                {ativo && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>}
              </span>
              <span className="flex-1 min-w-0 text-sm" style={{ color: 'var(--color-text)' }}>{s.name}</span>
              <span className="text-xs whitespace-nowrap" style={{ color: 'var(--color-gray)' }}>
                + {formatPrice(s.price)} · {s.duration_minutes} min
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function faixaPreco(opcoes: OpcaoProfissional[]): string {
  const precos = opcoes.map((o) => o.service.price)
  const min = Math.min(...precos)
  return Math.max(...precos) > min ? `a partir de ${formatPrice(min)}` : formatPrice(min)
}

function linkWhatsappNegocio(numero: string | null): string | null {
  if (!numero) return null
  let d = numero.replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) d = `55${d}`
  return d.length >= 12 ? `https://wa.me/${d}` : null
}

function mensagemErroVisitante(motivo: string, negocio: string): string {
  switch (motivo) {
    case 'horario_ocupado':
      return 'Esse horário acabou de ser reservado por outra pessoa. Escolha outro horário.'
    case 'horario_invalido':
      return 'Esse horário não está mais disponível. Escolha outro horário.'
    case 'telefone_invalido':
      return 'Confira o telefone. Coloque o DDD e o número, por exemplo (47) 99999-0000.'
    case 'nome_invalido':
      return 'Escreva o seu nome.'
    case 'limite_telefone':
      return `Este telefone já tem 3 horários marcados. Para marcar mais, fale com a ${negocio}.`
    case 'limite_negocio':
      return 'Muitos agendamentos ao mesmo tempo. Tente de novo em alguns minutos.'
    case 'agendamento_indisponivel':
      return `O agendamento pelo site está indisponível agora. Fale com a ${negocio}.`
    default:
      return 'Não foi possível confirmar o agendamento. Tente de novo.'
  }
}

function digitosTelefone(v: string): string {
  let d = v.replace(/\D/g, '')
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2)
  return d.slice(0, 11)
}

function mascaraTelefone(v: string): string {
  const d = digitosTelefone(v)
  if (d.length <= 2) return d.length ? `(${d}` : ''
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

function lerCliente(storageKey: string): { nome: string; telefone: string } {
  if (typeof window === 'undefined') return { nome: '', telefone: '' }
  try {
    const c = JSON.parse(localStorage.getItem(storageKey) || '{}') as { nome?: string; telefone?: string }
    return { nome: c.nome ?? '', telefone: c.telefone ?? '' }
  } catch {
    return { nome: '', telefone: '' }
  }
}

function GuestForm({
  storageKey,
  confirming,
  onSubmit,
  loginLink,
}: {
  storageKey: string
  confirming: boolean
  onSubmit: (nome: string, telefone: string) => void
  loginLink: React.ReactNode
}) {
  const [nome, setNome] = useState(() => lerCliente(storageKey).nome)
  const [telefone, setTelefone] = useState(() => lerCliente(storageKey).telefone)
  const [aviso, setAviso] = useState<string | null>(null)

  function enviar(e: React.FormEvent) {
    e.preventDefault()
    const n = nome.trim().replace(/\s+/g, ' ')
    const d = digitosTelefone(telefone)
    if (n.length < 2) return setAviso('Escreva o seu nome.')
    if (d.length < 10 || d.startsWith('0')) return setAviso('Coloque o telefone com DDD, por exemplo (47) 99999-0000.')
    setAviso(null)
    try { localStorage.setItem(storageKey, JSON.stringify({ nome: n, telefone: mascaraTelefone(d) })) } catch {}
    onSubmit(n, d)
  }

  const campo = { backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }

  return (
    <form onSubmit={enviar} className="mt-6 flex flex-col gap-3" noValidate>
      <div>
        <label htmlFor="cliente-nome" className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Seu nome</label>
        <input
          id="cliente-nome"
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          autoComplete="name"
          maxLength={80}
          className="w-full rounded-xl px-4 py-3 text-base outline-none min-h-[48px]"
          style={campo}
        />
      </div>
      <div>
        <label htmlFor="cliente-telefone" className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Telefone ou WhatsApp</label>
        <input
          id="cliente-telefone"
          value={telefone}
          onChange={(e) => setTelefone(mascaraTelefone(e.target.value))}
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="(47) 99999-0000"
          className="w-full rounded-xl px-4 py-3 text-base outline-none min-h-[48px]"
          style={campo}
        />
      </div>
      {aviso && (
        <p className="text-sm" style={{ color: 'var(--color-error)' }}>{aviso}</p>
      )}
      <button
        type="submit"
        disabled={confirming}
        className="w-full mt-1 rounded-xl py-3 text-sm font-semibold transition-colors min-h-[48px] disabled:opacity-60"
        style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
      >
        {confirming ? (
          <span className="inline-flex items-center gap-2">
            <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
            Confirmando...
          </span>
        ) : (
          'Confirmar agendamento'
        )}
      </button>
      {loginLink && (
        <p className="text-sm text-center" style={{ color: 'var(--color-gray)' }}>
          Já tem conta aqui? {loginLink}
        </p>
      )}
    </form>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-sm" style={{ color: 'var(--color-gray)' }}>{label}</span>
      <span className="text-sm font-medium" style={{ color: 'var(--color-text)' }}>{value}</span>
    </div>
  )
}

function CalendarGrid({
  year,
  month,
  scheduledDays,
  today,
  maxDate,
  selectedDate,
  onSelectDate,
}: {
  year: number
  month: number
  scheduledDays: Set<number>
  today: string
  maxDate: string
  selectedDate: string | null
  onSelectDate: (date: string) => void
}) {
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const cells: (number | null)[] = []
  for (let i = 0; i < firstDay; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)

  return (
    <div className="grid grid-cols-7 gap-1">
      {cells.map((day, i) => {
        if (day === null) return <div key={`empty-${i}`} />

        const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
        const hasSchedule = scheduledDays.has(day)
        const isPast = dateStr < today
        const isBeyondMax = dateStr > maxDate
        const isSelected = dateStr === selectedDate
        const isToday = dateStr === today
        const isAvailable = hasSchedule && !isPast && !isBeyondMax

        return (
          <button
            key={dateStr}
            onClick={() => isAvailable && onSelectDate(dateStr)}
            disabled={!isAvailable}
            className="aspect-square flex items-center justify-center rounded-lg text-sm transition-all relative"
            style={{
              backgroundColor: isSelected
                ? 'var(--color-primary)'
                : 'transparent',
              color: isSelected
                ? 'var(--color-on-primary)'
                : isAvailable
                  ? 'var(--color-text)'
                  : 'var(--color-faint)',
              cursor: isAvailable ? 'pointer' : 'default',
              fontWeight: isToday ? 700 : 400,
            }}
          >
            {day}
            {isToday && !isSelected && (
              <span
                className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full"
                style={{ backgroundColor: 'var(--color-accent)' }}
              />
            )}
          </button>
        )
      })}
    </div>
  )
}
