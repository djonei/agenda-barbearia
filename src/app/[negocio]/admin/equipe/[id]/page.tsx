'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useBusiness, useTenantHref } from '@/components/business-context'
import { ACESSOS_AGENDA, getMembershipFor, type AcessoAgenda, type StaffMembership } from '@/lib/staff'
import { DAY_NAMES } from '@/lib/constants'
import { formatPrice } from '@/lib/slots'
import type { Barber, BarberSchedule, CatalogoServico, Service } from '@/lib/types'
import { AtalhoAjuda } from '@/components/admin/atalho-ajuda'
import { AtalhoHistorico } from '@/components/admin/atalho-historico'

interface Member extends Barber {
  staff: { email: string; role: 'owner' | 'staff'; agenda_access: AcessoAgenda } | null
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Página de um profissional: dados (só o dono), foto e horários de atendimento.
 * O dono edita qualquer pessoa; quem não é dono só abre a própria página.
 */
export default function ProfissionalPage() {
  const { id } = useParams<{ id: string }>()
  const [supabase] = useState(() => createClient())
  const business = useBusiness()
  const href = useTenantHref()
  const label = business.staff_label || 'Profissional'

  const [member, setMember] = useState<Member | null>(null)
  const [membership, setMembership] = useState<StaffMembership | null>(null)
  const [loading, setLoading] = useState(true)
  const [versao, setVersao] = useState(0)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      const [m, res] = await Promise.all([
        getMembershipFor(supabase, business.id),
        supabase
          .from('barbers')
          .select('*, staff:business_staff(email, role, agenda_access)')
          .eq('id', id)
          .eq('business_id', business.id)
          .maybeSingle(),
      ])
      if (!vivo) return
      setMembership(m)
      setMember((res.data as Member) ?? null)
      setLoading(false)
    })()
    return () => { vivo = false }
  }, [supabase, business.id, id, versao])

  const isOwner = membership?.role === 'owner'
  const isSelf = !!membership?.barber_id && membership.barber_id === id

  const voltar = (
    <Link href={href('/admin/equipe')} className="inline-flex items-center gap-1 text-xs mb-3" style={{ color: 'var(--color-gray)' }}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M15 18l-6-6 6-6" /></svg>
      Equipe
    </Link>
  )

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <span className="inline-block w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!member || (!isOwner && !isSelf)) {
    return (
      <div className="px-4 py-4 max-w-3xl mx-auto">
        {voltar}
        <p className="rounded-xl p-6 text-center text-sm" style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-gray)' }}>
          {member ? 'Você só pode editar o seu próprio cadastro.' : `${label} não encontrado.`}
        </p>
      </div>
    )
  }

  return (
    <div className="px-4 py-4 max-w-3xl mx-auto pb-32">
      {voltar}
      <div className="flex items-center gap-2 mb-6 flex-wrap">
        <h1 className="text-3xl tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
          {member.name}
        </h1>
        {member.staff?.role === 'owner' && <Tag>DONO</Tag>}
        {!member.active && <Tag>INATIVO</Tag>}
        <AtalhoAjuda tela="/admin/equipe" />
        <AtalhoHistorico profissional={member.id} />
      </div>

      <Foto member={member} onChange={(url) => setMember({ ...member, avatar_url: url })} />

      {isOwner && <Dados key={versao} member={member} onSaved={() => setVersao((v) => v + 1)} />}

      <ServicosSecao key={`serv-${versao}`} barberId={member.id} businessId={business.id} />

      {isOwner && member.staff && member.staff.role !== 'owner' && member.staff_id && (
        <AcessoAgendaSecao key={`${member.staff_id}-${versao}`} staffId={member.staff_id} inicial={member.staff.agenda_access} />
      )}

      {isOwner && <ComissaoSecao key={`com-${member.id}`} barberId={member.id} />}

      <Horarios barberId={member.id} />

      <Link
        href={href('/admin/ausencias')}
        className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
        style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
        Ausências
      </Link>
    </div>
  )
}

interface LinhaServico {
  faz: boolean
  aberto: boolean // mostra os campos de preço e duração próprios
  preco: string // vazio = usa o do serviço
  duracao: string
}

/** Serviços que o profissional faz, marcados a partir do catálogo do negócio (o dono e o próprio editam). */
function ServicosSecao({ barberId, businessId }: { barberId: string; businessId: string }) {
  const [supabase] = useState(() => createClient())
  const href = useTenantHref()
  const [catalogo, setCatalogo] = useState<CatalogoServico[] | null>(null)
  const [vinculos, setVinculos] = useState<Service[]>([])
  const [linhas, setLinhas] = useState<Record<string, LinhaServico>>({})
  const [salvando, setSalvando] = useState(false)
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)
  const [recarga, setRecarga] = useState(0)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      const [cat, vinc] = await Promise.all([
        supabase.from('catalogo_servicos').select('*').eq('business_id', businessId).order('position').order('name'),
        supabase.from('services').select('*').eq('barber_id', barberId),
      ])
      if (!vivo) return
      const lista = (cat.data || []) as CatalogoServico[]
      const vs = (vinc.data || []) as Service[]
      setCatalogo(lista)
      setVinculos(vs)
      setLinhas(Object.fromEntries(lista.map((c) => {
        const v = vs.find((x) => x.catalogo_id === c.id)
        return [c.id, {
          faz: !!v?.oferece,
          aberto: !!(v?.preco_proprio || v?.duracao_propria),
          preco: v?.preco_proprio ? String(v.price) : '',
          duracao: v?.duracao_propria ? String(v.duration_minutes) : '',
        }]
      })))
    })()
    return () => { vivo = false }
  }, [supabase, businessId, barberId, recarga])

  const mudar = (id: string, parte: Partial<LinhaServico>) => {
    setAviso(null)
    setLinhas((ls) => ({ ...ls, [id]: { ...ls[id], ...parte } }))
  }

  async function salvar() {
    if (!catalogo) return
    setSalvando(true)
    setAviso(null)
    for (const c of catalogo) {
      const l = linhas[c.id]
      const v = vinculos.find((x) => x.catalogo_id === c.id)
      const dados = {
        oferece: l.faz,
        preco_proprio: l.faz && l.preco !== '',
        price: l.faz && l.preco !== '' ? parseFloat(l.preco) : null,
        duracao_propria: l.faz && l.duracao !== '',
        duration_minutes: l.faz && l.duracao !== '' ? parseInt(l.duracao) : null,
      }
      const mudou = v
        ? v.oferece !== dados.oferece || v.preco_proprio !== dados.preco_proprio || v.duracao_propria !== dados.duracao_propria ||
          (dados.preco_proprio && v.price !== dados.price) || (dados.duracao_propria && v.duration_minutes !== dados.duration_minutes)
        : l.faz
      if (!mudou) continue
      const res = v
        ? await supabase.from('services').update(dados).eq('id', v.id)
        : await supabase.from('services').insert({ ...dados, barber_id: barberId, catalogo_id: c.id })
      if (res.error) {
        setAviso({ ok: false, texto: 'Não foi possível salvar todos os serviços. Tente de novo.' })
        setSalvando(false)
        return
      }
    }
    setSalvando(false)
    setAviso({ ok: true, texto: 'Serviços salvos.' })
    setRecarga((n) => n + 1)
  }

  const marcados = catalogo ? catalogo.filter((c) => linhas[c.id]?.faz).length : 0

  return (
    <Secao titulo="Serviços">
      {catalogo === null ? (
        <p className="text-sm" style={{ color: 'var(--color-gray)' }}>Carregando...</p>
      ) : catalogo.length === 0 ? (
        <p className="text-sm" style={{ color: 'var(--color-gray)' }}>
          Nenhum serviço cadastrado ainda. Cadastre em <Link href={href('/admin/servicos')} className="underline">Serviços</Link>.
        </p>
      ) : (
        <>
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs" style={{ color: 'var(--color-gray)' }}>
              Marque o que faz. Por padrão vale o preço e a duração do serviço.
            </p>
            <button
              onClick={() => { const todos = marcados < catalogo.length; catalogo.forEach((c) => mudar(c.id, { faz: todos })) }}
              className="text-xs font-semibold shrink-0 ml-3"
              style={{ color: 'var(--color-accent)' }}
            >
              {marcados < catalogo.length ? 'Marcar todos' : 'Desmarcar todos'}
            </button>
          </div>
          <div className="flex flex-col gap-2">
            {catalogo.map((c) => {
              const l = linhas[c.id]
              if (!l) return null
              return (
                <div key={c.id} className="rounded-xl p-3" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', opacity: c.active ? 1 : 0.6 }}>
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input type="checkbox" checked={l.faz} onChange={(e) => mudar(c.id, { faz: e.target.checked })} className="w-4 h-4 shrink-0" />
                    <span className="flex-1 min-w-0 text-sm font-medium" style={{ color: 'var(--color-text)' }}>
                      {c.name}{!c.active && <span className="ml-2 text-[10px]" style={{ color: 'var(--color-gray)' }}>(inativo)</span>}
                    </span>
                    <span className="text-xs shrink-0" style={{ color: 'var(--color-gray)' }}>
                      {l.faz && l.duracao ? l.duracao : c.duration_minutes} min · {formatPrice(l.faz && l.preco ? Number(l.preco) : c.price)}
                    </span>
                  </label>
                  {l.faz && !l.aberto && (
                    <button onClick={() => mudar(c.id, { aberto: true })} className="text-[11px] mt-1 pl-7" style={{ color: 'var(--color-gray)' }}>
                      Preço ou duração diferente?
                    </button>
                  )}
                  {l.faz && l.aberto && (
                    <div className="flex items-center justify-between gap-2 mt-2 pl-7 text-[11px]" style={{ color: 'var(--color-gray)' }}>
                      <span>Valor só deste profissional (no serviço: {formatPrice(c.price)} · {c.duration_minutes} min)</span>
                      <button
                        onClick={() => mudar(c.id, { preco: '', duracao: '', aberto: false })}
                        className="font-semibold shrink-0"
                        style={{ color: 'var(--color-accent)' }}
                      >
                        Usar o do serviço
                      </button>
                    </div>
                  )}
                  {l.faz && l.aberto && (
                    <div className="grid grid-cols-2 gap-2 mt-2 pl-7">
                      <input
                        type="number" inputMode="decimal" step="0.01" value={l.preco}
                        onChange={(e) => mudar(c.id, { preco: e.target.value })}
                        placeholder={`Preço: R$ ${c.price}`} aria-label={`Preço próprio de ${c.name}`}
                        className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                        style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                      />
                      <input
                        type="number" inputMode="numeric" value={l.duracao}
                        onChange={(e) => mudar(c.id, { duracao: e.target.value })}
                        placeholder={`Duração: ${c.duration_minutes} min`} aria-label={`Duração própria de ${c.name}`}
                        className="w-full rounded-lg px-3 py-2 text-sm outline-none"
                        style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
                      />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          <div className="flex items-center gap-3 mt-3">
            <button
              onClick={salvar}
              disabled={salvando}
              className="rounded-xl px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
              style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
            >
              {salvando ? 'Salvando...' : 'Salvar serviços'}
            </button>
            {aviso && <span className="text-xs" style={{ color: aviso.ok ? 'var(--color-accent)' : 'var(--color-error)' }}>{aviso.texto}</span>}
          </div>
        </>
      )}
    </Secao>
  )
}

function Tag({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded" style={{ backgroundColor: 'var(--color-faint)', color: 'var(--color-gray)' }}>
      {children}
    </span>
  )
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="text-2xl mb-3 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
        {titulo}
      </h2>
      {children}
    </section>
  )
}

const inputStyle = {
  backgroundColor: 'var(--color-surface-2)',
  border: '1px solid var(--color-border)',
  color: 'var(--color-text)',
}

/* ---------- Foto ---------- */

// Reduz a imagem para no máximo maxSize × maxSize, em WebP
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
      canvas.getContext('2d')!.drawImage(img, 0, 0, width, height)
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

function Foto({ member, onChange }: { member: Member; onChange: (url: string) => void }) {
  const [supabase] = useState(() => createClient())
  const inputRef = useRef<HTMLInputElement>(null)
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function enviar(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setEnviando(true)
    setErro(null)
    try {
      const resized = await resizeImage(file)
      const path = `${member.id}/${Date.now()}.webp`
      const { error: upErr } = await supabase.storage.from('avatars').upload(path, resized, { contentType: 'image/webp', upsert: true })
      if (upErr) throw upErr
      const { data: { publicUrl } } = supabase.storage.from('avatars').getPublicUrl(path)
      const { error: updErr } = await supabase.from('barbers').update({ avatar_url: publicUrl }).eq('id', member.id)
      if (updErr) throw updErr
      onChange(publicUrl)
    } catch {
      setErro('Erro ao enviar a foto. Tente novamente.')
    } finally {
      setEnviando(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  return (
    <Secao titulo="Foto">
      <div className="flex items-center gap-4">
        <div
          className="w-20 h-20 rounded-full overflow-hidden flex items-center justify-center text-3xl font-bold flex-shrink-0"
          style={{ backgroundColor: 'var(--color-surface-2)', border: '2px solid var(--color-primary)', color: 'var(--color-accent)' }}
        >
          {member.avatar_url ? (
            <Image src={member.avatar_url} alt={member.name} width={80} height={80} className="object-cover w-full h-full" />
          ) : (
            member.name.charAt(0).toUpperCase()
          )}
        </div>
        <div>
          <button
            onClick={() => inputRef.current?.click()}
            disabled={enviando}
            className="rounded-xl px-4 py-2 text-xs font-semibold min-h-[40px] disabled:opacity-60"
            style={{ border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
          >
            {enviando ? 'Enviando…' : member.avatar_url ? 'Trocar foto' : 'Enviar foto'}
          </button>
          <p className="text-[11px] mt-1" style={{ color: 'var(--color-gray)' }}>Aparece no site, no cartão de quem atende.</p>
          {erro && <p className="text-xs mt-1" style={{ color: 'var(--color-error)' }}>{erro}</p>}
        </div>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={enviar} />
      </div>
    </Secao>
  )
}

/* ---------- Dados (só o dono) ---------- */

function Dados({ member, onSaved }: { member: Member; onSaved: () => void }) {
  const [supabase] = useState(() => createClient())
  const ownerAccess = member.staff?.role === 'owner'
  const [name, setName] = useState(member.name)
  const [email, setEmail] = useState(member.staff?.email || '')
  const [saving, setSaving] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [salvo, setSalvo] = useState(false)
  const mudou = name.trim() !== member.name || email.trim().toLowerCase() !== (member.staff?.email || '')

  async function salvar() {
    const cleanName = name.trim()
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanName) { setErro('Informe o nome.'); return }
    if (cleanEmail && !EMAIL_RE.test(cleanEmail)) { setErro('E-mail inválido.'); return }
    setSaving(true)
    setErro(null)
    setSalvo(false)
    try {
      if (cleanName !== member.name) {
        const { error } = await supabase.from('barbers').update({ name: cleanName }).eq('id', member.id)
        if (error) throw error
      }
      if (!ownerAccess && cleanEmail !== (member.staff?.email || '')) {
        if (member.staff_id && cleanEmail) {
          const { error } = await supabase.from('business_staff').update({ email: cleanEmail }).eq('id', member.staff_id)
          if (error) throw error
        } else if (member.staff_id && !cleanEmail) {
          const { error } = await supabase.from('barbers').update({ staff_id: null }).eq('id', member.id)
          if (error) throw error
          await supabase.from('business_staff').delete().eq('id', member.staff_id).eq('role', 'staff')
        } else if (cleanEmail) {
          const { data, error } = await supabase
            .from('business_staff')
            .insert({ business_id: member.business_id, email: cleanEmail, role: 'staff' })
            .select('id')
            .single()
          if (error) throw error
          const { error: e2 } = await supabase.from('barbers').update({ staff_id: data.id }).eq('id', member.id)
          if (e2) throw e2
        }
      }
      setSalvo(true)
      onSaved()
    } catch (e) {
      const code = (e as { code?: string })?.code
      setErro(code === '23505' ? 'Esse e-mail já tem acesso a este painel.' : 'Não foi possível salvar. Tente novamente.')
    }
    setSaving(false)
  }

  return (
    <Secao titulo="Dados">
      <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>Nome (como aparece no site)</label>
      <input
        value={name}
        onChange={(e) => { setName(e.target.value); setSalvo(false) }}
        maxLength={60}
        className="w-full rounded-xl px-4 py-3 text-sm mb-4 outline-none"
        style={inputStyle}
      />
      <label className="block text-xs font-medium mb-1" style={{ color: 'var(--color-gray)' }}>E-mail de acesso ao painel (opcional)</label>
      <input
        type="email"
        value={email}
        onChange={(e) => { setEmail(e.target.value); setSalvo(false) }}
        disabled={ownerAccess}
        placeholder="pessoa@gmail.com"
        className="w-full rounded-xl px-4 py-3 text-sm mb-1 outline-none disabled:opacity-60"
        style={inputStyle}
      />
      <p className="text-[11px] mb-3" style={{ color: 'var(--color-gray)' }}>
        {ownerAccess
          ? 'Este é o acesso do dono e não pode ser alterado aqui.'
          : 'Com e-mail, a pessoa entra com a conta Google dela, vê a própria agenda e ajusta a própria foto e os horários. Depois de salvar, você define aqui se ela também vê ou gerencia a agenda da equipe. Sem e-mail, só aparece no site.'}
      </p>
      {erro && (
        <p className="text-xs mb-3 px-3 py-2 rounded-lg" style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)' }}>{erro}</p>
      )}
      <div className="flex items-center gap-3">
        <button
          onClick={salvar}
          disabled={saving || !mudou}
          className="rounded-xl px-6 py-2 text-sm font-semibold min-h-[40px] disabled:opacity-50"
          style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
        >
          {saving ? 'Salvando…' : 'Salvar dados'}
        </button>
        {salvo && <span className="text-xs" style={{ color: 'var(--color-gray)' }}>Salvo.</span>}
      </div>
    </Secao>
  )
}

/* ---------- Comissão (só o dono) ---------- */

function ComissaoSecao({ barberId }: { barberId: string }) {
  const [supabase] = useState(() => createClient())
  const [valor, setValor] = useState('')
  const [salvo, setSalvo] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    let vivo = true
    supabase.from('comissoes').select('percentual').eq('barber_id', barberId).maybeSingle().then(({ data }) => {
      if (!vivo) return
      const v = data ? String(Number((data as { percentual: number }).percentual)).replace('.', ',') : ''
      setValor(v)
      setSalvo(v)
      setCarregando(false)
    })
    return () => { vivo = false }
  }, [supabase, barberId])

  async function salvar() {
    const limpo = valor.trim().replace(',', '.')
    setMsg(null)
    if (limpo === '') {
      setSalvando(true)
      const { error } = await supabase.from('comissoes').delete().eq('barber_id', barberId)
      setSalvando(false)
      if (error) { setMsg('Não foi possível salvar.'); return }
      setSalvo('')
      setMsg('Sem comissão.')
      return
    }
    const n = Number(limpo)
    if (!Number.isFinite(n) || n < 0 || n > 100) { setMsg('Informe um percentual entre 0 e 100.'); return }
    setSalvando(true)
    const { error } = await supabase
      .from('comissoes')
      .upsert({ barber_id: barberId, percentual: n, atualizado_em: new Date().toISOString() }, { onConflict: 'barber_id' })
    setSalvando(false)
    if (error) { setMsg('Não foi possível salvar.'); return }
    setSalvo(valor.trim())
    setMsg('Salvo.')
  }

  return (
    <Secao titulo="Comissão">
      <p className="text-xs mb-3" style={{ color: 'var(--color-gray)' }}>
        Percentual sobre o valor dos atendimentos. Aparece em Relatórios, junto com o quanto cada um faturou.
      </p>
      <div className="flex items-center gap-2">
        <div className="relative w-32">
          <input
            inputMode="decimal"
            value={valor}
            onChange={(e) => { setValor(e.target.value.replace(/[^0-9,.]/g, '')); setMsg(null) }}
            disabled={carregando}
            placeholder="0"
            aria-label="Percentual de comissão"
            className="w-full rounded-xl pl-4 pr-8 py-3 text-sm outline-none"
            style={inputStyle}
          />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm" style={{ color: 'var(--color-gray)' }}>%</span>
        </div>
        {valor.trim() !== (salvo ?? '') && (
          <button
            onClick={salvar}
            disabled={salvando}
            className="rounded-xl px-4 py-3 text-sm font-semibold disabled:opacity-60"
            style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
          >
            {salvando ? 'Salvando…' : 'Salvar'}
          </button>
        )}
        {msg && <span className="text-xs" style={{ color: msg.startsWith('Não') || msg.startsWith('Informe') ? 'var(--color-error)' : 'var(--color-gray)' }}>{msg}</span>}
      </div>
    </Secao>
  )
}

/* ---------- Acesso à agenda (só o dono, para quem tem login) ---------- */

function AcessoAgendaSecao({ staffId, inicial }: { staffId: string; inicial: AcessoAgenda }) {
  const [supabase] = useState(() => createClient())
  const [acesso, setAcesso] = useState<AcessoAgenda>(inicial)
  const [salvando, setSalvando] = useState(false)
  const [salvo, setSalvo] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  async function escolher(novo: AcessoAgenda) {
    if (novo === acesso || salvando) return
    const anterior = acesso
    setAcesso(novo)
    setSalvando(true)
    setSalvo(false)
    setErro(null)
    const { data, error } = await supabase.from('business_staff').update({ agenda_access: novo }).eq('id', staffId).select('id')
    setSalvando(false)
    if (error || !data?.length) {
      setAcesso(anterior)
      setErro('Não foi possível salvar. Tente de novo.')
      return
    }
    setSalvo(true)
  }

  return (
    <Secao titulo="Acesso à agenda">
      <div className="flex flex-col gap-2" role="radiogroup" aria-label="Acesso à agenda">
        {ACESSOS_AGENDA.map((o) => {
          const ativo = acesso === o.id
          return (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={ativo}
              onClick={() => escolher(o.id)}
              disabled={salvando}
              className="text-left rounded-xl px-4 py-3 flex items-start gap-3 transition-colors disabled:opacity-70"
              style={{
                backgroundColor: ativo ? 'color-mix(in srgb, var(--color-primary) 12%, var(--color-surface))' : 'var(--color-surface)',
                border: `1px solid ${ativo ? 'var(--color-primary)' : 'var(--color-border)'}`,
              }}
            >
              <span
                className="mt-0.5 w-4 h-4 rounded-full shrink-0 flex items-center justify-center"
                style={{ border: `2px solid ${ativo ? 'var(--color-primary)' : 'var(--color-faint)'}` }}
              >
                {ativo && <span className="w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--color-primary)' }} />}
              </span>
              <span>
                <span className="block text-sm font-semibold" style={{ color: 'var(--color-text)' }}>{o.titulo}</span>
                <span className="block text-xs mt-0.5" style={{ color: 'var(--color-gray)' }}>{o.texto}</span>
              </span>
            </button>
          )
        })}
      </div>
      {erro && (
        <p className="text-xs mt-3 px-3 py-2 rounded-lg" style={{ backgroundColor: 'var(--color-error-bg)', color: 'var(--color-error)' }}>{erro}</p>
      )}
      {salvo && <p className="text-xs mt-2" style={{ color: 'var(--color-gray)' }}>Salvo. Se a pessoa estiver com o painel aberto, a mudança aparece ao recarregar a página.</p>}
    </Secao>
  )
}

/* ---------- Horários de atendimento ---------- */

// start_time / end_time do dia derivam dos períodos da manhã e da tarde
function computeStartEnd(s: Partial<BarberSchedule>): { start_time: string; end_time: string } {
  const starts: string[] = []
  const ends: string[] = []
  if (s.morning_active && s.morning_start) starts.push(s.morning_start.substring(0, 5))
  if (s.morning_active && s.morning_end) ends.push(s.morning_end.substring(0, 5))
  if (s.afternoon_active && s.afternoon_start) starts.push(s.afternoon_start.substring(0, 5))
  if (s.afternoon_active && s.afternoon_end) ends.push(s.afternoon_end.substring(0, 5))
  const start_time = starts.length > 0 ? starts.reduce((a, b) => (a < b ? a : b)) : '09:00'
  const end_time = ends.length > 0 ? ends.reduce((a, b) => (a > b ? a : b)) : '19:00'
  return { start_time, end_time }
}

const TRACK = ['active', 'morning_active', 'morning_start', 'morning_end', 'afternoon_active', 'afternoon_start', 'afternoon_end', 'slot_duration_minutes', 'start_time', 'end_time'] as const

function Horarios({ barberId }: { barberId: string }) {
  const [supabase] = useState(() => createClient())
  const [salvos, setSalvos] = useState<BarberSchedule[]>([])
  const [locais, setLocais] = useState<BarberSchedule[]>([])
  const [carregando, setCarregando] = useState(true)
  const [saving, setSaving] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [versao, setVersao] = useState(0)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      const { data } = await supabase.from('barber_schedules').select('*').eq('barber_id', barberId)
      if (!vivo) return
      const lista = (data || []) as BarberSchedule[]
      setSalvos(lista)
      setLocais(lista.map((s) => ({ ...s, ...computeStartEnd(s) })))
      setCarregando(false)
    })()
    return () => { vivo = false }
  }, [supabase, barberId, versao])

  const alterado = locais.some((l) => {
    const s = salvos.find((x) => x.id === l.id)
    if (!s) return true
    return TRACK.some((k) => String(l[k] ?? '').substring(0, 5) !== String(s[k] ?? '').substring(0, 5))
  })

  function alterar(dow: number, changes: Partial<BarberSchedule>) {
    setLocais((prev) => {
      const idx = prev.findIndex((s) => s.day_of_week === dow)
      if (idx !== -1) {
        const updated = { ...prev[idx], ...changes }
        const next = [...prev]
        next[idx] = { ...updated, ...computeStartEnd(updated) }
        return next
      }
      const base: BarberSchedule = {
        id: `new-${barberId}-${dow}`,
        barber_id: barberId,
        day_of_week: dow,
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
      return [...prev, { ...base, ...computeStartEnd(base) }]
    })
  }

  async function salvar() {
    setSaving(true)
    setErro(null)
    try {
      for (const l of locais) {
        const s = salvos.find((x) => x.id === l.id)
        if (l.id.startsWith('new-')) {
          const { id: _id, ...rest } = l // eslint-disable-line @typescript-eslint/no-unused-vars
          const { error } = await supabase.from('barber_schedules').insert(rest)
          if (error) throw error
        } else if (s && TRACK.some((k) => String(l[k] ?? '').substring(0, 5) !== String(s[k] ?? '').substring(0, 5))) {
          const { error } = await supabase.from('barber_schedules').update({
            active: l.active,
            morning_active: l.morning_active,
            morning_start: l.morning_start,
            morning_end: l.morning_end,
            afternoon_active: l.afternoon_active,
            afternoon_start: l.afternoon_start,
            afternoon_end: l.afternoon_end,
            slot_duration_minutes: l.slot_duration_minutes,
            start_time: l.start_time,
            end_time: l.end_time,
          }).eq('id', l.id)
          if (error) throw error
        }
      }
      setVersao((v) => v + 1)
    } catch {
      setErro('Erro ao salvar. Tente novamente.')
    }
    setSaving(false)
  }

  return (
    <Secao titulo="Horários de atendimento">
      {carregando ? (
        <div className="flex items-center justify-center py-8">
          <span className="inline-block w-5 h-5 border-2 border-current border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {[0, 1, 2, 3, 4, 5, 6].map((dow) => (
            <DayScheduleRow key={dow} dayOfWeek={dow} schedule={locais.find((s) => s.day_of_week === dow)} onChange={(c) => alterar(dow, c)} />
          ))}
        </div>
      )}

      {alterado && (
        <div
          className="fixed bottom-16 md:bottom-0 left-0 md:left-60 right-0 z-30 flex items-center justify-between gap-3 px-4 md:px-6 py-3"
          style={{ backgroundColor: 'var(--color-surface)', borderTop: '1px solid var(--color-border)', boxShadow: '0 -4px 24px rgba(0,0,0,0.3)' }}
        >
          <p className="text-xs md:text-sm" style={{ color: erro ? 'var(--color-error)' : 'var(--color-gray)' }}>
            {erro ?? 'Horários alterados.'}
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => { setLocais(salvos.map((s) => ({ ...s, ...computeStartEnd(s) }))); setErro(null) }}
              className="px-4 py-2 rounded-xl text-sm min-h-[40px]"
              style={{ border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}
            >
              Descartar
            </button>
            <button
              onClick={salvar}
              disabled={saving}
              className="px-5 py-2 rounded-xl text-sm font-semibold min-h-[40px] disabled:opacity-60"
              style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
            >
              {saving ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </div>
      )}
    </Secao>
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
  const active = schedule?.active ?? false
  const morningActive = schedule?.morning_active ?? true
  const afternoonActive = schedule?.afternoon_active ?? true
  const campo = 'w-full rounded-lg px-2 py-1.5 text-xs outline-none'
  const campoStyle = { backgroundColor: 'var(--color-surface-3)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }

  const periodo = (
    titulo: string,
    ativo: boolean,
    chaveAtivo: 'morning_active' | 'afternoon_active',
    chaveInicio: 'morning_start' | 'afternoon_start',
    chaveFim: 'morning_end' | 'afternoon_end',
    padraoInicio: string,
    padraoFim: string,
  ) => (
    <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', opacity: ativo ? 1 : 0.5 }}>
      <label className="flex items-center gap-2 cursor-pointer mb-2">
        <input type="checkbox" checked={ativo} onChange={(e) => onChange({ [chaveAtivo]: e.target.checked })} className="w-3.5 h-3.5" />
        <span className="text-xs font-medium" style={{ color: 'var(--color-gray)' }}>{titulo}</span>
      </label>
      {ativo && (
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] mb-0.5" style={{ color: 'var(--color-gray)' }}>Início</label>
            <input type="time" value={schedule?.[chaveInicio]?.substring(0, 5) ?? padraoInicio} onChange={(e) => onChange({ [chaveInicio]: e.target.value })} className={campo} style={campoStyle} />
          </div>
          <div>
            <label className="block text-[10px] mb-0.5" style={{ color: 'var(--color-gray)' }}>Fim</label>
            <input type="time" value={schedule?.[chaveFim]?.substring(0, 5) ?? padraoFim} onChange={(e) => onChange({ [chaveFim]: e.target.value })} className={campo} style={campoStyle} />
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="rounded-xl p-3" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', opacity: active ? 1 : 0.6 }}>
      <div className="flex items-center justify-between mb-2">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={active} onChange={(e) => onChange({ active: e.target.checked })} className="w-4 h-4" />
          <span className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>{DAY_NAMES[dayOfWeek]}</span>
        </label>
        {active && (
          <div className="flex items-center gap-1.5">
            <label className="text-[10px]" style={{ color: 'var(--color-gray)' }}>Intervalo</label>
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
          {periodo('Manhã', morningActive, 'morning_active', 'morning_start', 'morning_end', '09:00', '12:00')}
          {periodo('Tarde', afternoonActive, 'afternoon_active', 'afternoon_start', 'afternoon_end', '13:00', '19:00')}
        </div>
      )}
    </div>
  )
}
