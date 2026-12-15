'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { ACESSOS_AGENDA, type AcessoAgenda } from '@/lib/staff'

/** Pessoa com acesso ao painel sem estar ligada a um profissional (recepção, dono que não atende). */
export interface Acesso {
  id: string
  email: string
  role: 'owner' | 'staff'
  agenda_access: AcessoAgenda
  nome: string | null
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// Quem não atende sempre vê a agenda da equipe: "só a própria" não faria sentido
const OPCOES = ACESSOS_AGENDA.filter((o) => o.id !== 'propria')
const inputStyle = { backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }

export function AcessosPainel({
  businessId,
  acessos,
  isOwner,
  onChange,
}: {
  businessId: string
  acessos: Acesso[]
  isOwner: boolean
  onChange: () => void
}) {
  const [supabase] = useState(() => createClient())
  const [novo, setNovo] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)

  async function mudarAcesso(a: Acesso, acesso: AcessoAgenda) {
    setBusy(a.id)
    setAviso(null)
    const { data, error } = await supabase.from('business_staff').update({ agenda_access: acesso }).eq('id', a.id).select('id')
    setBusy(null)
    if (error || !data?.length) setAviso('Não foi possível salvar. Tente de novo.')
    onChange()
  }

  async function remover(a: Acesso) {
    if (!window.confirm(`Tirar o acesso de ${a.nome || a.email} ao painel?`)) return
    setBusy(a.id)
    setAviso(null)
    const { error } = await supabase.rpc('remover_acesso_painel', { p_staff: a.id })
    setBusy(null)
    if (error) setAviso('Não foi possível remover. Tente de novo.')
    onChange()
  }

  return (
    <section className="mt-8">
      <div className="flex items-center justify-between mb-1">
        <h2 className="text-lg font-semibold" style={{ color: 'var(--color-text)' }}>Recepção e outros acessos</h2>
        {isOwner && (
          <button
            onClick={() => { setAviso(null); setNovo(true) }}
            className="rounded-xl px-3 py-2 text-xs font-semibold min-h-[36px]"
            style={{ color: 'var(--color-accent)', border: '1px solid var(--color-border)' }}
          >
            + Adicionar
          </button>
        )}
      </div>
      <p className="text-xs mb-3" style={{ color: 'var(--color-gray)' }}>
        Pessoas que usam o painel mas não atendem: não aparecem na agenda nem no site e não contam no limite do plano.
      </p>

      {aviso && <p className="text-xs mb-3" style={{ color: 'var(--color-error)' }}>{aviso}</p>}

      {acessos.length === 0 ? (
        <div className="rounded-xl p-4 text-center text-xs" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
          Ninguém ainda. Use &quot;Adicionar&quot; para dar acesso a uma recepcionista, por exemplo.
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {acessos.map((a) => (
            <div key={a.id} className="rounded-xl p-4" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-semibold truncate" style={{ color: 'var(--color-text)' }}>{a.nome || a.email}</p>
                    {a.role === 'owner' && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--color-faint)', color: 'var(--color-gray)' }}>DONO</span>
                    )}
                  </div>
                  <p className="text-xs truncate" style={{ color: 'var(--color-gray)' }}>
                    {[
                      a.nome ? a.email : null,
                      a.role === 'owner' ? 'acesso total' : isOwner ? null : ACESSOS_AGENDA.find((o) => o.id === a.agenda_access)?.titulo,
                    ].filter(Boolean).join(' · ')}
                  </p>
                </div>
                {isOwner && a.role !== 'owner' && (
                  <button
                    onClick={() => remover(a)}
                    disabled={busy === a.id}
                    aria-label={`Remover acesso de ${a.nome || a.email}`}
                    className="p-2 rounded-lg shrink-0"
                    style={{ color: 'var(--color-error)', border: '1px solid var(--color-border)' }}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="3 6 5 6 21 6"/>
                      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                    </svg>
                  </button>
                )}
              </div>
              {isOwner && a.role !== 'owner' && (
                <select
                  value={a.agenda_access === 'propria' ? 'ver_equipe' : a.agenda_access}
                  onChange={(e) => mudarAcesso(a, e.target.value as AcessoAgenda)}
                  disabled={busy === a.id}
                  className="mt-3 w-full rounded-xl px-3 py-2.5 text-sm outline-none"
                  style={inputStyle}
                  aria-label="Acesso à agenda"
                >
                  {OPCOES.map((o) => <option key={o.id} value={o.id}>{o.titulo}</option>)}
                </select>
              )}
            </div>
          ))}
        </div>
      )}

      {novo && <NovoAcesso businessId={businessId} onClose={() => setNovo(false)} onSaved={() => { setNovo(false); onChange() }} />}
    </section>
  )
}

function NovoAcesso({ businessId, onClose, onSaved }: { businessId: string; onClose: () => void; onSaved: () => void }) {
  const [supabase] = useState(() => createClient())
  const [nome, setNome] = useState('')
  const [email, setEmail] = useState('')
  const [acesso, setAcesso] = useState<AcessoAgenda>('gerenciar_equipe')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function salvar() {
    const n = nome.trim()
    const e = email.trim().toLowerCase()
    if (!n) { setErro('Informe o nome.'); return }
    if (!EMAIL_RE.test(e)) { setErro('Informe um e-mail válido (a conta Google que a pessoa usa).'); return }
    setSalvando(true)
    setErro(null)
    const { error } = await supabase.rpc('adicionar_acesso_painel', { p_business: businessId, p_nome: n, p_email: e, p_acesso: acesso })
    setSalvando(false)
    if (error) {
      setErro(error.code === '23505' ? 'Esse e-mail já tem acesso a este painel.' : 'Não foi possível salvar. Tente novamente.')
      return
    }
    onSaved()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.7)' }} onClick={onClose}>
      <div
        className="w-full max-w-md rounded-2xl p-5"
        style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
        onClick={(ev) => ev.stopPropagation()}
      >
        <h2 className="text-2xl tracking-wide mb-1" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
          Adicionar acesso
        </h2>
        <p className="text-xs mb-4" style={{ color: 'var(--color-gray)' }}>
          Para quem usa o painel mas não atende, como a recepção. A pessoa entra com a conta Google do e-mail informado.
        </p>

        <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Nome</label>
        <input value={nome} onChange={(ev) => setNome(ev.target.value)} autoFocus maxLength={60} className="w-full rounded-xl px-4 py-3 text-sm mb-4 outline-none" style={inputStyle} />

        <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>E-mail de acesso</label>
        <input type="email" value={email} onChange={(ev) => setEmail(ev.target.value)} placeholder="pessoa@gmail.com" className="w-full rounded-xl px-4 py-3 text-sm mb-4 outline-none" style={inputStyle} />

        <div className="flex flex-col gap-2 mb-4" role="radiogroup" aria-label="Acesso à agenda">
          {OPCOES.map((o) => {
            const ativo = acesso === o.id
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={ativo}
                onClick={() => setAcesso(o.id)}
                className="text-left rounded-xl px-4 py-3"
                style={{
                  backgroundColor: ativo ? 'color-mix(in srgb, var(--color-primary) 12%, var(--color-surface))' : 'var(--color-surface)',
                  border: `1px solid ${ativo ? 'var(--color-primary)' : 'var(--color-border)'}`,
                }}
              >
                <span className="block text-sm font-semibold" style={{ color: 'var(--color-text)' }}>{o.titulo}</span>
                <span className="block text-xs mt-0.5" style={{ color: 'var(--color-gray)' }}>{o.texto}</span>
              </button>
            )
          })}
        </div>

        {erro && (
          <p className="text-xs mb-3 px-3 py-2 rounded-lg" style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)' }}>{erro}</p>
        )}

        <div className="flex gap-2">
          <button onClick={onClose} className="flex-1 rounded-xl py-3 text-sm font-semibold" style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
            Cancelar
          </button>
          <button
            onClick={salvar}
            disabled={salvando}
            className="flex-1 rounded-xl py-3 text-sm font-semibold disabled:opacity-60"
            style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
          >
            {salvando ? 'Salvando…' : 'Adicionar'}
          </button>
        </div>
      </div>
    </div>
  )
}
