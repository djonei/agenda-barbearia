'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useBusiness, useTenantHref } from '@/components/business-context'
import { calculateAvailableSlots, formatDate, formatDateDisplay, formatPrice, nowInSaoPaulo } from '@/lib/slots'
import { DAY_NAMES_SHORT } from '@/lib/constants'
import { linkGoogleAgenda, mensagemErroLink, prazoTexto, type MeuHorario } from '@/lib/agenda-cliente'
import type { Appointment, BarberSchedule, BlockedSlot, TimeSlot } from '@/lib/types'

type Faixa = { start_time: string; end_time: string }

export default function MeuHorarioView({ token, inicial, schedules }: { token: string; inicial: MeuHorario; schedules: BarberSchedule[] }) {
  const supabase = createClient()
  const business = useBusiness()
  const href = useTenantHref()
  const [h, setH] = useState(inicial)
  const [modo, setModo] = useState<'ver' | 'remarcar' | 'cancelar'>('ver')
  const [aviso, setAviso] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [enviando, setEnviando] = useState(false)

  const ativo = h.status === 'active'
  const agora = nowInSaoPaulo()
  const horaAgora = `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`
  const passou = `${h.data} ${h.fim.slice(0, 5)}` <= `${formatDate(agora)} ${horaAgora}`

  async function recarregar() {
    const { data } = await supabase.rpc('agendamento_por_token', { p_token: token })
    if (data) setH(data as MeuHorario)
  }

  async function cancelar() {
    setEnviando(true)
    setErro(null)
    const { error } = await supabase.rpc('cancelar_por_token', { p_token: token })
    setEnviando(false)
    if (error) return setErro(mensagemErroLink(error.message, business.name))
    await recarregar()
    setModo('ver')
    setAviso('Horário cancelado. Obrigado por avisar!')
  }

  async function remarcar(data: string, hora: string) {
    setEnviando(true)
    setErro(null)
    const { error } = await supabase.rpc('remarcar_por_token', { p_token: token, p_date: data, p_start: hora })
    setEnviando(false)
    if (error) {
      setErro(mensagemErroLink(error.code === '23P01' ? '23P01' : error.message, business.name))
      return false
    }
    await recarregar()
    setModo('ver')
    setAviso('Horário remarcado! Se tinha salvo na agenda do celular, salve de novo.')
    return true
  }

  return (
    <main className="min-h-dvh px-4 py-6 max-w-lg mx-auto">
      <Link href={href()} className="text-sm" style={{ color: 'var(--color-gray)' }}>← {business.name}</Link>
      <h1 className="text-3xl mt-3 mb-4 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
        {modo === 'remarcar' ? 'Remarcar' : 'Seu horário'}
      </h1>

      {aviso && (
        <div className="mb-4 rounded-lg px-4 py-3 text-sm" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-primary)', color: 'var(--color-text)' }}>
          {aviso}
        </div>
      )}

      <div className="rounded-xl p-5 flex flex-col gap-3" style={{ backgroundColor: 'var(--color-surface)', border: `1px solid ${ativo ? 'var(--color-border)' : 'var(--color-error)'}` }}>
        {!ativo && (
          <p className="text-sm font-semibold" style={{ color: 'var(--color-error)' }}>
            Cancelado{h.cancelado_por === 'barber' ? ` pela ${business.name}` : ''}
          </p>
        )}
        {h.cliente && <Linha rotulo="Nome" valor={h.cliente} />}
        <Linha rotulo={business.staff_label} valor={h.profissional.nome} />
        {h.servico && <Linha rotulo="Serviço" valor={h.servico.nome} />}
        <Linha rotulo="Data" valor={formatDateDisplay(h.data)} />
        <Linha rotulo="Horário" valor={`${h.inicio.slice(0, 5)} às ${h.fim.slice(0, 5)}`} />
        {h.servico && <Linha rotulo="Valor" valor={formatPrice(h.servico.preco)} destaque />}
        {business.address && <Linha rotulo="Endereço" valor={business.address} />}
      </div>

      {erro && (
        <div className="mt-4 rounded-lg px-4 py-3 text-sm" style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)', border: '1px solid var(--color-error)' }}>
          {erro}
        </div>
      )}

      {modo === 'ver' && ativo && !passou && (
        <div className="mt-5 flex flex-col gap-2">
          <p className="text-xs font-medium" style={{ color: 'var(--color-gray)' }}>Salve na agenda do celular para receber o lembrete:</p>
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => window.open(linkGoogleAgenda(h, window.location.href.split('?')[0], business.address), '_blank', 'noopener')}
              className="rounded-xl py-3 text-sm font-semibold text-center min-h-[48px]"
              style={{ border: '1px solid var(--color-primary)', color: 'var(--color-accent)' }}
            >
              Google Agenda
            </button>
            <a
              href={href(`/meu-horario/${token}/calendario`)}
              className="rounded-xl py-3 text-sm font-semibold text-center min-h-[48px]"
              style={{ border: '1px solid var(--color-primary)', color: 'var(--color-accent)' }}
            >
              iPhone / outros
            </a>
          </div>

          {h.pode_alterar ? (
            <div className="grid grid-cols-2 gap-2 mt-3">
              <button
                onClick={() => { setModo('remarcar'); setAviso(null); setErro(null) }}
                className="rounded-xl py-3 text-sm font-semibold min-h-[48px]"
                style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
              >
                Remarcar
              </button>
              <button
                onClick={() => { setModo('cancelar'); setAviso(null); setErro(null) }}
                className="rounded-xl py-3 text-sm font-semibold min-h-[48px]"
                style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)', border: '1px solid var(--color-error)' }}
              >
                Cancelar
              </button>
            </div>
          ) : (
            <p className="text-sm mt-3" style={{ color: 'var(--color-gray)' }}>
              {prazoTexto(h.cancelar_ate_horas ?? 1)}: para mudar, fale direto com a {business.name}.
            </p>
          )}
          <p className="text-xs mt-3" style={{ color: 'var(--color-gray)' }}>
            Guarde este link: é por ele que você vê, remarca ou cancela este horário.
          </p>
        </div>
      )}

      {modo === 'cancelar' && (
        <div className="mt-5">
          <p className="text-sm mb-3" style={{ color: 'var(--color-text)' }}>Tem certeza que quer cancelar este horário?</p>
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setModo('ver')} className="rounded-xl py-3 text-sm min-h-[48px]" style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
              Voltar
            </button>
            <button
              onClick={cancelar}
              disabled={enviando}
              className="rounded-xl py-3 text-sm font-semibold min-h-[48px] disabled:opacity-50"
              style={{ backgroundColor: 'var(--color-error)', color: '#fff' }}
            >
              {enviando ? 'Cancelando...' : 'Sim, cancelar'}
            </button>
          </div>
        </div>
      )}

      {modo === 'remarcar' && (
        <EscolherNovoHorario
          h={h}
          schedules={schedules}
          enviando={enviando}
          onVoltar={() => { setModo('ver'); setErro(null) }}
          onConfirmar={remarcar}
        />
      )}

      {!ativo && (
        <Link
          href={href(h.profissional.slug ? `/agendar/${h.profissional.slug}` : '/')}
          className="block mt-5 rounded-xl py-3 text-sm font-semibold text-center min-h-[48px]"
          style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
        >
          Marcar um novo horário
        </Link>
      )}
    </main>
  )
}

function EscolherNovoHorario({
  h,
  schedules,
  enviando,
  onVoltar,
  onConfirmar,
}: {
  h: MeuHorario
  schedules: BarberSchedule[]
  enviando: boolean
  onVoltar: () => void
  onConfirmar: (data: string, hora: string) => Promise<boolean>
}) {
  const supabase = createClient()
  const duracao = h.servico?.duracao ?? 30
  // Próximos dias com expediente (mesma janela do agendamento pelo site)
  const dias: string[] = []
  const base = nowInSaoPaulo()
  for (let i = 0; i <= (h.janela_dias ?? 30); i++) {
    const d = new Date(base)
    d.setDate(base.getDate() + i)
    if (schedules.some((s) => s.day_of_week === d.getDay())) dias.push(formatDate(d))
  }
  const [dia, setDia] = useState<string | null>(dias.includes(h.data) ? h.data : dias[0] ?? null)
  const [slots, setSlots] = useState<TimeSlot[] | null>(null)
  const [hora, setHora] = useState<string | null>(null)
  const [recarga, setRecarga] = useState(0)
  const fileira = useRef<HTMLDivElement>(null)
  // Mostra o dia escolhido na fileira (o atual do agendamento pode estar mais à frente)
  useEffect(() => {
    fileira.current?.querySelector<HTMLElement>('[data-sel="1"]')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [])

  useEffect(() => {
    if (!dia) return
    let vivo = true
    ;(async () => {
      setSlots(null)
      setHora(null)
      const schedule = schedules.find((s) => s.day_of_week === new Date(dia + 'T12:00:00').getDay()) || null
      const [busy, bloq] = await Promise.all([
        supabase.rpc('get_busy_ranges', { p_barber: h.profissional.id, p_date: dia }),
        supabase.rpc('get_blocked_ranges', { p_barber: h.profissional.id, p_date: dia }),
      ])
      // O próprio horário atual não conta como ocupado
      const ocupados = ((busy.data || []) as Faixa[])
        .filter((r) => !(dia === h.data && r.start_time.slice(0, 5) === h.inicio.slice(0, 5) && r.end_time.slice(0, 5) === h.fim.slice(0, 5)))
        .map((r) => ({ ...r, status: 'active' }) as Appointment)
      const lista = calculateAvailableSlots(dia, schedule, ocupados, (bloq.data || []) as BlockedSlot[], duracao, false, h.antecedencia_minutos ?? 60, h.servico?.intervalo ?? 0)
      if (vivo) setSlots(lista.filter((s) => s.available && !(dia === h.data && s.time === h.inicio.slice(0, 5))))
    })()
    return () => { vivo = false }
  }, [dia, recarga]) // eslint-disable-line react-hooks/exhaustive-deps

  async function confirmar() {
    if (!dia || !hora) return
    const ok = await onConfirmar(dia, hora)
    if (!ok) setRecarga((n) => n + 1) // horário pode ter sido ocupado: atualiza a lista
  }

  return (
    <div className="mt-5">
      <p className="text-xs font-medium mb-2" style={{ color: 'var(--color-gray)' }}>Escolha o dia</p>
      <div ref={fileira} className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4">
        {dias.map((d) => {
          const obj = new Date(d + 'T12:00:00')
          const sel = d === dia
          return (
            <button
              key={d}
              data-sel={sel ? '1' : undefined}
              onClick={() => setDia(d)}
              className="shrink-0 rounded-xl px-3 py-2 text-center min-w-[56px]"
              style={{
                backgroundColor: sel ? 'var(--color-primary)' : 'var(--color-surface)',
                color: sel ? 'var(--color-on-primary)' : 'var(--color-text)',
                border: `1px solid ${sel ? 'var(--color-primary)' : 'var(--color-border)'}`,
              }}
            >
              <span className="block text-[10px] uppercase">{DAY_NAMES_SHORT[obj.getDay()]}</span>
              <span className="block text-base font-bold">{obj.getDate()}</span>
              <span className="block text-[10px]">{obj.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</span>
            </button>
          )
        })}
      </div>

      <p className="text-xs font-medium mt-4 mb-2" style={{ color: 'var(--color-gray)' }}>Escolha o horário</p>
      {!dia ? (
        <p className="text-sm" style={{ color: 'var(--color-gray)' }}>Sem dias disponíveis.</p>
      ) : slots === null ? (
        <p className="text-sm" style={{ color: 'var(--color-gray)' }}>Carregando...</p>
      ) : slots.length === 0 ? (
        <p className="text-sm" style={{ color: 'var(--color-gray)' }}>Nenhum horário livre nesse dia. Escolha outro dia.</p>
      ) : (
        <div className="grid grid-cols-4 gap-2">
          {slots.map((s) => (
            <button
              key={s.time}
              onClick={() => setHora(s.time)}
              className="rounded-xl py-3 text-sm font-medium min-h-[48px]"
              style={{
                backgroundColor: hora === s.time ? 'var(--color-primary)' : 'var(--color-surface)',
                color: hora === s.time ? 'var(--color-on-primary)' : 'var(--color-text)',
                border: '1px solid var(--color-primary)',
              }}
            >
              {s.time}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 mt-5">
        <button onClick={onVoltar} className="rounded-xl py-3 text-sm min-h-[48px]" style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
          Voltar
        </button>
        <button
          onClick={confirmar}
          disabled={!hora || enviando}
          className="rounded-xl py-3 text-sm font-semibold min-h-[48px] disabled:opacity-50"
          style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
        >
          {enviando ? 'Salvando...' : hora ? `Confirmar ${hora}` : 'Confirmar'}
        </button>
      </div>
    </div>
  )
}

function Linha({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="text-sm" style={{ color: 'var(--color-gray)' }}>{rotulo}</span>
      <span className="text-sm font-medium text-right" style={{ color: destaque ? 'var(--color-accent)' : 'var(--color-text)' }}>{valor}</span>
    </div>
  )
}
