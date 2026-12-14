'use client'

import { useState, useEffect, useCallback } from 'react'
import Image from 'next/image'
import { createClient } from '@/lib/supabase/client'
import { useBusiness } from '@/components/business-context'
import { getMembershipFor } from '@/lib/staff'
import type { Barber } from '@/lib/types'

interface Member extends Barber {
  staff: { email: string; role: 'owner' | 'staff' } | null
  services: { count: number }[]
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default function EquipePage() {
  const supabase = createClient()
  const business = useBusiness()
  const label = business.staff_label || 'Profissional'
  const labelPlural = business.staff_label_plural || 'Profissionais'

  const [members, setMembers] = useState<Member[]>([])
  const [isOwner, setIsOwner] = useState(false)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<Member | null>(null)
  const [showNew, setShowNew] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const fetchData = useCallback(async () => {
    const [membership, res] = await Promise.all([
      getMembershipFor(supabase, business.id),
      supabase
        .from('barbers')
        .select('*, staff:business_staff(email, role), services(count)')
        .eq('business_id', business.id)
        .not('slug', 'is', null)
        .order('active', { ascending: false })
        .order('name'),
    ])
    setIsOwner(membership?.role === 'owner')
    setMembers((res.data || []) as Member[])
    setLoading(false)
  }, [supabase, business.id])

  useEffect(() => { fetchData() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  /** Agendamentos ativos de hoje em diante: impedem desativar/remover sem antes remarcar. */
  async function futureAppointments(barberId: string): Promise<number> {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
    const { count } = await supabase
      .from('appointments')
      .select('id', { count: 'exact', head: true })
      .eq('barber_id', barberId)
      .eq('status', 'active')
      .gte('date', today)
    return count ?? 0
  }

  async function toggleActive(m: Member) {
    setNotice(null)
    setBusyId(m.id)
    if (m.active) {
      const n = await futureAppointments(m.id)
      if (n > 0) {
        setNotice(`${m.name} tem ${n} agendamento${n > 1 ? 's' : ''} marcado${n > 1 ? 's' : ''}. Cancele ou remarque na Agenda antes de desativar.`)
        setBusyId(null)
        return
      }
    }
    const { error } = await supabase.from('barbers').update({ active: !m.active }).eq('id', m.id)
    if (error?.code === 'PL001') setNotice(limitMessage)
    else if (error) setNotice('Não foi possível alterar. Tente novamente.')
    else setNotice(m.active ? `${m.name} foi desativado e não aparece mais no site.` : `${m.name} voltou a aparecer no site.`)
    setBusyId(null)
    fetchData()
  }

  async function remove(m: Member) {
    setNotice(null)
    const n = await futureAppointments(m.id)
    if (n > 0) {
      setNotice(`${m.name} tem ${n} agendamento${n > 1 ? 's' : ''} marcado${n > 1 ? 's' : ''}. Cancele ou remarque na Agenda antes de remover.`)
      return
    }
    if (!window.confirm(`Remover ${m.name} da equipe?`)) return
    setBusyId(m.id)
    const { data, error } = await supabase.rpc('remove_professional', { p_barber: m.id })
    if (error) setNotice('Não foi possível remover. Tente novamente.')
    else if (data === 'desativado') setNotice(`${m.name} tem histórico de atendimentos, então foi desativado (o histórico fica guardado).`)
    else setNotice(`${m.name} foi removido da equipe.`)
    setBusyId(null)
    fetchData()
  }

  const activeCount = members.filter((m) => m.active).length
  const limit = business.staff_limit
  const atLimit = limit !== null && activeCount >= limit
  const limitMessage = `Seu plano permite até ${limit} ${limit === 1 ? label.toLowerCase() : labelPlural.toLowerCase()} ativos. Para ter mais gente na equipe, fale com o meunegocio.vip e mude de plano.`

  return (
    <div className="px-4 py-4 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-2">
        <h1 className="text-3xl tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
          Equipe
        </h1>
        {isOwner && (
          <button
            onClick={() => { if (atLimit) { setNotice(limitMessage); return } setNotice(null); setShowNew(true) }}
            className="rounded-xl px-4 py-2 text-xs font-semibold min-h-[40px] flex items-center gap-1"
            style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
            </svg>
            Adicionar
          </button>
        )}
      </div>
      <p className="text-xs mb-5" style={{ color: 'var(--color-gray)' }}>
        {limit !== null
          ? `${activeCount} de ${limit} ${limit === 1 ? label.toLowerCase() : labelPlural.toLowerCase()} do seu plano.`
          : `${activeCount} ${activeCount === 1 ? label.toLowerCase() : labelPlural.toLowerCase()} no site.`}
        {!isOwner && !loading && ' Somente o dono do negócio pode adicionar ou remover pessoas.'}
      </p>

      {notice && (
        <div
          className="rounded-xl px-4 py-3 mb-4 text-sm"
          style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
        >
          {notice}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <span className="inline-block w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
        </div>
      ) : members.length === 0 ? (
        <div
          className="rounded-xl p-6 text-center text-sm"
          style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
        >
          Ninguém na equipe ainda. Clique em &quot;Adicionar&quot;.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {members.map((m) => {
            const services = m.services?.[0]?.count ?? 0
            const isOwnerRow = m.staff?.role === 'owner'
            return (
              <div
                key={m.id}
                className="rounded-xl p-4 flex items-center gap-3"
                style={{
                  backgroundColor: 'var(--color-surface)',
                  border: '1px solid var(--color-border)',
                  opacity: m.active ? 1 : 0.55,
                }}
              >
                <div
                  className="w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 overflow-hidden"
                  style={{ border: '2px solid var(--color-primary)', backgroundColor: 'var(--color-surface-2)', color: 'var(--color-accent)' }}
                >
                  {m.avatar_url ? (
                    <Image src={m.avatar_url} alt={m.name} width={44} height={44} className="object-cover w-full h-full" />
                  ) : (
                    m.name.charAt(0).toUpperCase()
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="text-sm font-semibold truncate" style={{ color: 'var(--color-text)' }}>{m.name}</p>
                    {isOwnerRow && <Tag>DONO</Tag>}
                    {!m.active && <Tag>INATIVO</Tag>}
                  </div>
                  <p className="text-xs truncate" style={{ color: 'var(--color-gray)' }}>
                    {services} serviço{services === 1 ? '' : 's'}
                    {' · '}
                    {m.staff?.email ? `acesso: ${m.staff.email}` : 'sem acesso ao painel'}
                  </p>
                </div>

                {isOwner && (
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      onClick={() => { setNotice(null); setEditing(m) }}
                      aria-label={`Editar ${m.name}`}
                      className="p-2 rounded-lg"
                      style={{ color: 'var(--color-accent)', border: '1px solid var(--color-border)' }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
                        <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
                      </svg>
                    </button>
                    <button
                      onClick={() => toggleActive(m)}
                      disabled={busyId === m.id}
                      className="text-[11px] px-2 py-1.5 rounded"
                      style={{ color: 'var(--color-gray)', border: '1px solid var(--color-border)' }}
                    >
                      {m.active ? 'Desativar' : 'Ativar'}
                    </button>
                    {!isOwnerRow && (
                      <button
                        onClick={() => remove(m)}
                        disabled={busyId === m.id}
                        aria-label={`Remover ${m.name}`}
                        className="p-2 rounded-lg"
                        style={{ color: 'var(--color-error)', border: '1px solid var(--color-border)' }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <polyline points="3 6 5 6 21 6"/>
                          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                          <path d="M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                        </svg>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      <p className="text-xs mt-6" style={{ color: 'var(--color-gray)' }}>
        Foto e horários de cada pessoa ficam em Config; serviços e preços, em Serviços.
      </p>

      {showNew && (
        <MemberModal
          businessId={business.id}
          label={label}
          members={members.filter((m) => m.active)}
          onClose={() => setShowNew(false)}
          onSaved={(msg) => { setShowNew(false); setNotice(msg); fetchData() }}
          limitMessage={limitMessage}
        />
      )}
      {editing && (
        <MemberModal
          businessId={business.id}
          label={label}
          member={editing}
          members={[]}
          onClose={() => setEditing(null)}
          onSaved={(msg) => { setEditing(null); setNotice(msg); fetchData() }}
        />
      )}
    </div>
  )
}

function Tag({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--color-faint)', color: 'var(--color-gray)' }}>
      {children}
    </span>
  )
}

function MemberModal({
  businessId,
  label,
  member,
  members,
  onClose,
  onSaved,
  limitMessage,
}: {
  businessId: string
  label: string
  member?: Member
  members: Member[]
  onClose: () => void
  onSaved: (message: string) => void
  limitMessage?: string
}) {
  const supabase = createClient()
  const isEditing = !!member
  const ownerAccess = member?.staff?.role === 'owner'

  const [name, setName] = useState(member?.name || '')
  const [email, setEmail] = useState(member?.staff?.email || '')
  const [copyFrom, setCopyFrom] = useState<string>(members[0]?.id || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSave() {
    const cleanName = name.trim()
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanName) { setError('Informe o nome.'); return }
    if (cleanEmail && !EMAIL_RE.test(cleanEmail)) { setError('E-mail inválido.'); return }
    setSaving(true)
    setError(null)

    try {
      if (!isEditing) {
        const { error: rpcError } = await supabase.rpc('add_professional', {
          p_business: businessId,
          p_name: cleanName,
          p_email: cleanEmail || null,
          p_copy_from: copyFrom || null,
        })
        if (rpcError) throw rpcError
        onSaved(`${cleanName} foi adicionado e já aparece no site, com horário padrão (seg–sex 9h–19h, sáb 9h–17h). Ajuste em Config se precisar.`)
        return
      }

      const m = member!
      if (cleanName !== m.name) {
        const { error: e } = await supabase.from('barbers').update({ name: cleanName }).eq('id', m.id)
        if (e) throw e
      }

      if (!ownerAccess && cleanEmail !== (m.staff?.email || '')) {
        if (m.staff_id && cleanEmail) {
          const { error: e } = await supabase.from('business_staff').update({ email: cleanEmail }).eq('id', m.staff_id)
          if (e) throw e
        } else if (m.staff_id && !cleanEmail) {
          const { error: e1 } = await supabase.from('barbers').update({ staff_id: null }).eq('id', m.id)
          if (e1) throw e1
          await supabase.from('business_staff').delete().eq('id', m.staff_id).eq('role', 'staff')
        } else if (cleanEmail) {
          const { data, error: e1 } = await supabase
            .from('business_staff')
            .insert({ business_id: businessId, email: cleanEmail, role: 'staff' })
            .select('id')
            .single()
          if (e1) throw e1
          const { error: e2 } = await supabase.from('barbers').update({ staff_id: data.id }).eq('id', m.id)
          if (e2) throw e2
        }
      }
      onSaved(`${cleanName} foi atualizado.`)
    } catch (e) {
      const code = (e as { code?: string })?.code
      setError(
        code === '23505' ? 'Esse e-mail já tem acesso a este painel.'
          : code === 'PL001' ? (limitMessage ?? 'Limite do plano atingido.')
          : 'Não foi possível salvar. Tente novamente.',
      )
      setSaving(false)
    }
  }

  const inputStyle = {
    backgroundColor: 'var(--color-surface-2)',
    border: '1px solid var(--color-border)',
    color: 'var(--color-text)',
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.7)' }} onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl p-5"
        style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-2xl tracking-wide mb-4" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
          {isEditing ? `Editar ${label.toLowerCase()}` : `Adicionar ${label.toLowerCase()}`}
        </h2>

        <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Nome (como aparece no site)</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
          maxLength={60}
          className="w-full rounded-xl px-4 py-3 text-sm mb-4 outline-none"
          style={inputStyle}
        />

        <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>
          E-mail de acesso ao painel (opcional)
        </label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={ownerAccess}
          placeholder="pessoa@gmail.com"
          className="w-full rounded-xl px-4 py-3 text-sm mb-1 outline-none disabled:opacity-60"
          style={inputStyle}
        />
        <p className="text-[11px] mb-4" style={{ color: 'var(--color-gray)' }}>
          {ownerAccess
            ? 'Este é o acesso do dono e não pode ser alterado aqui.'
            : 'Com e-mail, a pessoa entra com a conta Google dela e vê a agenda. Sem e-mail, só aparece no site.'}
        </p>

        {!isEditing && members.length > 0 && (
          <>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Serviços e preços</label>
            <select
              value={copyFrom}
              onChange={(e) => setCopyFrom(e.target.value)}
              className="w-full rounded-xl px-4 py-3 text-sm mb-4 outline-none"
              style={inputStyle}
            >
              {members.map((m) => (
                <option key={m.id} value={m.id}>Copiar de {m.name}</option>
              ))}
              <option value="">Começar sem serviços</option>
            </select>
          </>
        )}

        {error && (
          <p className="text-xs mb-3 px-3 py-2 rounded-lg" style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)' }}>
            {error}
          </p>
        )}

        <div className="flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 rounded-xl py-3 text-sm font-semibold"
            style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
          >
            Cancelar
          </button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="flex-1 rounded-xl py-3 text-sm font-semibold disabled:opacity-60"
            style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
          >
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      </div>
    </div>
  )
}
