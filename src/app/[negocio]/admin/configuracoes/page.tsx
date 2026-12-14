'use client'

import { useState, useEffect, useCallback, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useBusiness, useTenantHref } from '@/components/business-context'
import { DAY_NAMES } from '@/lib/constants'
import type { Barber, BarberSchedule } from '@/lib/types'
import { capasDaCategoria } from '@/lib/business'

// Resize an image to maxSize × maxSize, converting to WebP
async function resizeImage(file: File, maxSize = 256): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new window.Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const canvas = document.createElement('canvas')
      let { width, height } = img
      if (width > height) {
        if (width > maxSize) { height = Math.round((height * maxSize) / width); width = maxSize }
      } else {
        if (height > maxSize) { width = Math.round((width * maxSize) / height); height = maxSize }
      }
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0, width, height)
      canvas.toBlob(
        (blob) => { if (blob) resolve(blob); else reject(new Error('Falha ao converter imagem')) },
        'image/webp',
        0.85,
      )
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Falha ao carregar imagem')) }
    img.src = url
  })
}

// Derive start_time / end_time from the morning+afternoon periods
function computeStartEnd(s: Partial<BarberSchedule>): { start_time: string; end_time: string } {
  const starts: string[] = []
  const ends: string[] = []
  if (s.morning_active && s.morning_start) starts.push(s.morning_start.substring(0, 5))
  if (s.morning_active && s.morning_end)   ends.push(s.morning_end.substring(0, 5))
  if (s.afternoon_active && s.afternoon_start) starts.push(s.afternoon_start.substring(0, 5))
  if (s.afternoon_active && s.afternoon_end)   ends.push(s.afternoon_end.substring(0, 5))
  const start_time = starts.length > 0 ? starts.reduce((a, b) => (a < b ? a : b)) : '09:00'
  const end_time   = ends.length   > 0 ? ends.reduce((a, b)   => (a > b ? a : b)) : '19:00'
  return { start_time, end_time }
}

export default function ConfiguracoesPage() {
  const supabase = createClient()
  const business = useBusiness()
  const tenantHref = useTenantHref()

  const [barbers, setBarbers] = useState<Barber[]>([])
  const [savedSchedules, setSavedSchedules]   = useState<BarberSchedule[]>([])
  const [localSchedules, setLocalSchedules]   = useState<BarberSchedule[]>([])
  const [selectedBarberId, setSelectedBarberId] = useState<string | null>(null)
  const [loading, setLoading]   = useState(true)
  const [saving, setSaving]     = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [avatarUploading, setAvatarUploading] = useState(false)
  const [avatarError, setAvatarError] = useState<string | null>(null)
  const avatarInputRef = useRef<HTMLInputElement>(null)

  // Dirty check — include start_time/end_time so drift from computeStartEnd is detected
  const TRACK = ['active','morning_active','morning_start','morning_end','afternoon_active','afternoon_start','afternoon_end','slot_duration_minutes','start_time','end_time'] as const
  const isDirty = localSchedules.some((local) => {
    const saved = savedSchedules.find((s) => s.id === local.id)
    if (!saved) return true
    return TRACK.some((k) => {
      const lv = String(local[k] ?? '').substring(0, 5)
      const sv = String(saved[k] ?? '').substring(0, 5)
      return lv !== sv
    })
  })

  const fetchData = useCallback(async () => {
    setLoading(true)
    const barbersRes = await supabase
      .from('barbers').select('*').eq('business_id', business.id).eq('active', true).not('slug', 'is', null).order('name')
    const schedulesRes = await supabase
      .from('barber_schedules').select('*').in('barber_id', ((barbersRes.data || []) as Barber[]).map((b) => b.id))
    const barbersData     = (barbersRes.data    || []) as Barber[]
    const schedulesData   = (schedulesRes.data  || []) as BarberSchedule[]
    // Apply computeStartEnd so localSchedules always has correct start_time/end_time
    const corrected = schedulesData.map((s) => {
      const { start_time, end_time } = computeStartEnd(s)
      return { ...s, start_time, end_time }
    })
    setBarbers(barbersData)
    setSavedSchedules(schedulesData)
    setLocalSchedules(structuredClone(corrected))
    if (!selectedBarberId && barbersData.length > 0) setSelectedBarberId(barbersData[0].id)
    setLoading(false)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { fetchData() }, [fetchData])

  // Update only local state — no DB call
  function updateLocal(dayOfWeek: number, changes: Partial<BarberSchedule>) {
    setLocalSchedules((prev) => {
      const idx = prev.findIndex(
        (s) => s.barber_id === selectedBarberId && s.day_of_week === dayOfWeek
      )
      if (idx !== -1) {
        const updated = { ...prev[idx], ...changes }
        const { start_time, end_time } = computeStartEnd(updated)
        const next = [...prev]
        next[idx] = { ...updated, start_time, end_time }
        return next
      }
      // New row (no existing schedule for this day)
      if (!selectedBarberId) return prev
      const base: BarberSchedule = {
        id: `new-${selectedBarberId}-${dayOfWeek}`,
        barber_id: selectedBarberId,
        day_of_week: dayOfWeek,
        active: true,
        morning_active: true,
        morning_start: '09:00',
        morning_end: '12:00',
        afternoon_active: true,
        afternoon_start: '13:00',
        afternoon_end: '19:00',
        slot_duration_minutes: 30,
        start_time: '09:00',
        end_time: '19:00',
        ...changes,
      }
      const { start_time, end_time } = computeStartEnd(base)
      return [...prev, { ...base, start_time, end_time }]
    })
  }

  async function handleSave() {
    setSaving(true)
    setSaveError(null)
    try {
      for (const local of localSchedules) {
        const saved = savedSchedules.find((s) => s.id === local.id)
        const isNew = local.id.startsWith('new-')

        if (isNew) {
          const { id: _id, ...rest } = local
          await supabase.from('barber_schedules').insert(rest)
        } else if (saved) {
          const changed = TRACK.some(
            (k) => String(local[k] ?? '').substring(0, 5) !== String(saved[k] ?? '').substring(0, 5)
          )
          if (changed) {
            await supabase.from('barber_schedules').update({
              active: local.active,
              morning_active: local.morning_active,
              morning_start: local.morning_start,
              morning_end: local.morning_end,
              afternoon_active: local.afternoon_active,
              afternoon_start: local.afternoon_start,
              afternoon_end: local.afternoon_end,
              slot_duration_minutes: local.slot_duration_minutes,
              start_time: local.start_time,
              end_time: local.end_time,
            }).eq('id', local.id)
          }
        }
      }
      await fetchData()
    } catch {
      setSaveError('Erro ao salvar. Tente novamente.')
    }
    setSaving(false)
  }

  const barberSchedules = localSchedules.filter((s) => s.barber_id === selectedBarberId)
  const selectedBarber = barbers.find((b) => b.id === selectedBarberId) ?? null

  async function handleAvatarUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file || !selectedBarberId) return
    setAvatarUploading(true)
    setAvatarError(null)
    try {
      const resized = await resizeImage(file)
      const path = `${selectedBarberId}/${Date.now()}.webp`
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(path, resized, { contentType: 'image/webp', upsert: true })
      if (uploadError) throw uploadError
      const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(path)
      const { error: updateError } = await supabase
        .from('barbers')
        .update({ avatar_url: publicUrl })
        .eq('id', selectedBarberId)
      if (updateError) throw updateError
      setBarbers((prev) => prev.map((b) => b.id === selectedBarberId ? { ...b, avatar_url: publicUrl } : b))
    } catch {
      setAvatarError('Erro ao enviar foto. Tente novamente.')
    } finally {
      setAvatarUploading(false)
      if (avatarInputRef.current) avatarInputRef.current.value = ''
    }
  }

  return (
    <div className="px-4 py-4 max-w-3xl mx-auto pb-28">

      {/* Avatar section */}
      {selectedBarber && (
        <div className="mb-6 flex items-center gap-4">
          <div className="relative flex-shrink-0">
            <div
              className="w-16 h-16 rounded-full overflow-hidden flex items-center justify-center text-2xl font-bold"
              style={{ backgroundColor: 'var(--color-surface)', border: '2px solid var(--color-border)', color: 'var(--color-text)' }}
            >
              {selectedBarber.avatar_url ? (
                <Image
                  src={selectedBarber.avatar_url}
                  alt={selectedBarber.name}
                  width={64}
                  height={64}
                  className="object-cover w-full h-full"
                  unoptimized={selectedBarber.avatar_url.startsWith('/') }
                />
              ) : (
                selectedBarber.name.charAt(0).toUpperCase()
              )}
            </div>
            <button
              onClick={() => avatarInputRef.current?.click()}
              disabled={avatarUploading}
              title="Trocar foto"
              className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full flex items-center justify-center disabled:opacity-50"
              style={{ backgroundColor: 'var(--color-primary)', border: '2px solid var(--color-bg)' }}
            >
              {avatarUploading ? (
                <span className="inline-block w-3 h-3 border-2 border-current border-t-transparent rounded-full animate-spin" />
              ) : (
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/>
                  <circle cx="12" cy="13" r="4"/>
                </svg>
              )}
            </button>
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarUpload}
            />
          </div>
          <div>
            <p className="text-base font-semibold" style={{ color: 'var(--color-text)' }}>
              {selectedBarber.name}
            </p>
            <p className="text-xs" style={{ color: 'var(--color-gray)' }}>
              {avatarUploading ? 'Enviando foto...' : 'Clique na câmera para trocar o avatar'}
            </p>
            {avatarError && (
              <p className="text-xs mt-0.5" style={{ color: 'var(--color-error)' }}>{avatarError}</p>
            )}
          </div>
        </div>
      )}

      {/* Barber selector */}
      <div className="mb-6">
        <label className="block text-xs font-medium mb-2" style={{ color: 'var(--color-gray)' }}>
          Configurando:
        </label>
        <div className="flex items-center gap-2">
          {barbers.map((b) => (
            <button
              key={b.id}
              onClick={() => setSelectedBarberId(b.id)}
              className="px-4 py-2 rounded-xl text-xs font-semibold min-h-[40px]"
              style={{
                backgroundColor: selectedBarberId === b.id ? 'var(--color-primary)' : 'transparent',
                color: selectedBarberId === b.id ? 'var(--color-on-primary)' : 'var(--color-gray)',
                border: `1px solid ${selectedBarberId === b.id ? 'var(--color-primary)' : 'var(--color-border)'}`,
              }}
            >
              {b.name}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <span className="inline-block w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          <CapaDoSite />

          <ModoAgendamento />

          {/* Bloqueios link */}
          <div className="mb-4">
            <Link
              href={tenantHref('/admin/bloqueios')}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2"/>
                <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
              </svg>
              Bloqueios
            </Link>
          </div>

          {/* Schedule section */}
          <section className="mb-8">
            <h2
              className="text-2xl mb-3 tracking-wide"
              style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
            >
              Horário de funcionamento
            </h2>
            <div className="flex flex-col gap-2">
              {[0, 1, 2, 3, 4, 5, 6].map((dow) => {
                const schedule = barberSchedules.find((s) => s.day_of_week === dow)
                return (
                  <DayScheduleRow
                    key={dow}
                    dayOfWeek={dow}
                    schedule={schedule}
                    onChange={(changes) => updateLocal(dow, changes)}
                  />
                )
              })}
            </div>
          </section>

        </>
      )}

      {/* Floating save bar */}
      {isDirty && (
        <div
          className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-between gap-4 px-6 py-4"
          style={{
            backgroundColor: 'var(--color-surface)',
            borderTop: '1px solid var(--color-border)',
            boxShadow: '0 -4px 24px rgba(0,0,0,0.4)',
          }}
        >
          <p className="text-sm" style={{ color: 'var(--color-gray)' }}>
            Há alterações não salvas.
          </p>
          <div className="flex items-center gap-3">
            {saveError && (
              <span className="text-xs" style={{ color: 'var(--color-error)' }}>{saveError}</span>
            )}
            <button
              onClick={() => {
                setLocalSchedules(structuredClone(savedSchedules))
                setSaveError(null)
              }}
              className="px-4 py-2 rounded-xl text-sm min-h-[40px]"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
            >
              Descartar
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="px-6 py-2 rounded-xl text-sm font-semibold min-h-[40px] disabled:opacity-60"
              style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
            >
              {saving ? (
                <span className="flex items-center gap-2">
                  <span className="inline-block w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin" />
                  Salvando...
                </span>
              ) : (
                'Salvar'
              )}
            </button>
          </div>
        </div>
      )}

    </div>
  )
}

function DayScheduleRow({
  dayOfWeek,
  schedule,
  onChange,
}: {
  dayOfWeek: number
  schedule: BarberSchedule | undefined
  onChange: (changes: Partial<BarberSchedule>) => void
}) {
  const active          = schedule?.active          ?? false
  const morningActive   = schedule?.morning_active   ?? true
  const afternoonActive = schedule?.afternoon_active ?? true

  return (
    <div
      className="rounded-xl p-3"
      style={{
        backgroundColor: 'var(--color-surface)',
        border: '1px solid var(--color-border)',
        opacity: active ? 1 : 0.6,
      }}
    >
      {/* Day header */}
      <div className="flex items-center justify-between mb-2">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => onChange({ active: e.target.checked })}
            className="w-4 h-4"
          />
          <span className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
            {DAY_NAMES[dayOfWeek]}
          </span>
        </label>
        {active && (
          <div className="flex items-center gap-1.5">
            <label className="text-[10px]" style={{ color: 'var(--color-gray)' }}>Slot</label>
            <select
              value={schedule?.slot_duration_minutes ?? 30}
              onChange={(e) => onChange({ slot_duration_minutes: parseInt(e.target.value) })}
              className="rounded-lg px-2 py-1 text-xs outline-none"
              style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
            >
              <option value="15">15 min</option>
              <option value="30">30 min</option>
              <option value="45">45 min</option>
              <option value="60">60 min</option>
            </select>
          </div>
        )}
      </div>

      {active && (
        <div className="flex flex-col gap-2 mt-1">
          {/* Morning */}
          <div
            className="rounded-lg p-2"
            style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', opacity: morningActive ? 1 : 0.5 }}
          >
            <label className="flex items-center gap-2 cursor-pointer mb-2">
              <input
                type="checkbox"
                checked={morningActive}
                onChange={(e) => onChange({ morning_active: e.target.checked })}
                className="w-3.5 h-3.5"
              />
              <span className="text-xs font-medium" style={{ color: 'var(--color-gray)' }}>Manhã</span>
            </label>
            {morningActive && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] mb-0.5" style={{ color: 'var(--color-gray)' }}>Início</label>
                  <input
                    type="time"
                    value={schedule?.morning_start?.substring(0, 5) ?? '09:00'}
                    onChange={(e) => onChange({ morning_start: e.target.value })}
                    className="w-full rounded-lg px-2 py-1.5 text-xs outline-none"
                    style={{ backgroundColor: 'var(--color-surface-3)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                  />
                </div>
                <div>
                  <label className="block text-[10px] mb-0.5" style={{ color: 'var(--color-gray)' }}>Fim</label>
                  <input
                    type="time"
                    value={schedule?.morning_end?.substring(0, 5) ?? '12:00'}
                    onChange={(e) => onChange({ morning_end: e.target.value })}
                    className="w-full rounded-lg px-2 py-1.5 text-xs outline-none"
                    style={{ backgroundColor: 'var(--color-surface-3)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Afternoon */}
          <div
            className="rounded-lg p-2"
            style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', opacity: afternoonActive ? 1 : 0.5 }}
          >
            <label className="flex items-center gap-2 cursor-pointer mb-2">
              <input
                type="checkbox"
                checked={afternoonActive}
                onChange={(e) => onChange({ afternoon_active: e.target.checked })}
                className="w-3.5 h-3.5"
              />
              <span className="text-xs font-medium" style={{ color: 'var(--color-gray)' }}>Tarde</span>
            </label>
            {afternoonActive && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] mb-0.5" style={{ color: 'var(--color-gray)' }}>Início</label>
                  <input
                    type="time"
                    value={schedule?.afternoon_start?.substring(0, 5) ?? '13:00'}
                    onChange={(e) => onChange({ afternoon_start: e.target.value })}
                    className="w-full rounded-lg px-2 py-1.5 text-xs outline-none"
                    style={{ backgroundColor: 'var(--color-surface-3)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                  />
                </div>
                <div>
                  <label className="block text-[10px] mb-0.5" style={{ color: 'var(--color-gray)' }}>Fim</label>
                  <input
                    type="time"
                    value={schedule?.afternoon_end?.substring(0, 5) ?? '19:00'}
                    onChange={(e) => onChange({ afternoon_end: e.target.value })}
                    className="w-full rounded-lg px-2 py-1.5 text-xs outline-none"
                    style={{ backgroundColor: 'var(--color-surface-3)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}


/* ---------- Como o cliente confirma o horário ---------- */

function ModoAgendamento() {
  const supabase = createClient()
  const router = useRouter()
  const business = useBusiness()
  const [modo, setModo] = useState({ guest: business.booking_guest, account: business.booking_account })
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [salvo, setSalvo] = useState(false)

  async function alterar(campo: 'guest' | 'account', valor: boolean) {
    const novo = { ...modo, [campo]: valor }
    if (!novo.guest && !novo.account) return
    const anterior = modo
    setModo(novo)
    setSalvando(true)
    setErro(null)
    setSalvo(false)
    const { error } = await supabase
      .from('businesses')
      .update({ booking_guest: novo.guest, booking_account: novo.account })
      .eq('id', business.id)
    setSalvando(false)
    if (error) {
      setModo(anterior)
      setErro('Não foi possível salvar. Tente de novo.')
      return
    }
    setSalvo(true)
    router.refresh()
  }

  const opcoes = [
    {
      campo: 'guest' as const,
      titulo: 'Só nome e telefone',
      texto: 'O cliente escolhe o horário e informa o nome e o telefone. É o jeito mais rápido e o que menos faz o cliente desistir.',
    },
    {
      campo: 'account' as const,
      titulo: 'Com conta (Google ou e-mail e senha)',
      texto: 'O cliente entra com a conta Google ou cria uma senha. Com conta, ele pode ver e cancelar os próprios horários pelo site.',
    },
  ]

  return (
    <section className="mb-8">
      <h2 className="text-2xl mb-1 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
        Como o cliente confirma o horário
      </h2>
      <p className="text-xs mb-3" style={{ color: 'var(--color-gray)' }}>
        Marque uma ou as duas opções. Com as duas, o cliente escolhe na hora de confirmar.
      </p>
      <div className="flex flex-col gap-2">
        {opcoes.map((o) => {
          const marcado = modo[o.campo]
          const unico = marcado && !(o.campo === 'guest' ? modo.account : modo.guest)
          return (
            <label
              key={o.campo}
              className="flex items-start gap-3 rounded-xl p-4"
              style={{
                backgroundColor: 'var(--color-surface)',
                border: `1px solid ${marcado ? 'var(--color-primary)' : 'var(--color-border)'}`,
                cursor: unico || salvando ? 'default' : 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={marcado}
                disabled={unico || salvando}
                onChange={(e) => alterar(o.campo, e.target.checked)}
                className="mt-0.5 w-4 h-4 shrink-0"
                style={{ accentColor: 'var(--color-primary)' }}
              />
              <span>
                <span className="block text-sm font-semibold" style={{ color: 'var(--color-text)' }}>{o.titulo}</span>
                <span className="block text-xs mt-0.5" style={{ color: 'var(--color-gray)' }}>{o.texto}</span>
                {unico && (
                  <span className="block text-[11px] mt-1" style={{ color: 'var(--color-gray)' }}>
                    Para desmarcar esta, marque a outra antes.
                  </span>
                )}
              </span>
            </label>
          )
        })}
      </div>
      {erro && <p className="text-xs mt-2" style={{ color: 'var(--color-error)' }}>{erro}</p>}
      {salvo && !erro && <p className="text-xs mt-2" style={{ color: 'var(--color-gray)' }}>Salvo.</p>}
    </section>
  )
}


/* ---------- Capa do site (foto no topo da página) ---------- */

function CapaDoSite() {
  const supabase = createClient()
  const router = useRouter()
  const business = useBusiness()
  const prontas = capasDaCategoria(business.category)
  const [atual, setAtual] = useState<string | null>(business.background_url)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const propria = atual && !prontas.includes(atual) ? atual : null
  const opcoes: (string | null)[] = [...(propria ? [propria] : []), ...prontas, null]

  async function escolher(url: string | null) {
    if (url === atual || salvando) return
    const anterior = atual
    setAtual(url)
    setSalvando(true)
    setErro(null)
    const { error } = await supabase.from('businesses').update({ background_url: url }).eq('id', business.id)
    setSalvando(false)
    if (error) {
      setAtual(anterior)
      setErro('Não foi possível salvar. Tente de novo.')
      return
    }
    router.refresh()
  }

  return (
    <section className="mb-8">
      <h2 className="text-2xl mb-1 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
        Capa do site
      </h2>
      <p className="text-xs mb-3" style={{ color: 'var(--color-gray)' }}>
        A foto que aparece no topo da sua página, atrás da logo. Toque em uma para trocar.
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {opcoes.map((url) => {
          const marcada = url === atual
          return (
            <button
              key={url ?? 'sem-foto'}
              type="button"
              onClick={() => escolher(url)}
              disabled={salvando}
              aria-pressed={marcada}
              className="relative aspect-video overflow-hidden rounded-xl text-xs"
              style={{
                backgroundColor: 'var(--color-surface-2)',
                border: `2px solid ${marcada ? 'var(--color-primary)' : 'var(--color-border)'}`,
                color: 'var(--color-gray)',
                cursor: salvando ? 'default' : 'pointer',
              }}
            >
              {url ? (
                <Image src={url} alt="" fill sizes="(min-width: 640px) 180px, 45vw" className="object-cover" unoptimized={!url.startsWith('/')} />
              ) : (
                <span className="absolute inset-0 flex items-center justify-center">Sem foto</span>
              )}
              {url === propria && (
                <span className="absolute left-1.5 top-1.5 rounded px-1.5 py-0.5 text-[10px]" style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-text)' }}>
                  Sua foto
                </span>
              )}
              {marcada && (
                <span
                  className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold"
                  style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
                >
                  ✓
                </span>
              )}
            </button>
          )
        })}
      </div>
      {erro && <p className="text-xs mt-2" style={{ color: 'var(--color-error)' }}>{erro}</p>}
    </section>
  )
}
