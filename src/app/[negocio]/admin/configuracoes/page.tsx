'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useBusiness } from '@/components/business-context'
import { capasDaCategoria } from '@/lib/business'
import { getMembershipFor } from '@/lib/staff'
import { AtalhoAjuda } from '@/components/admin/atalho-ajuda'

/**
 * Meu site: configurações do negócio (não de um profissional).
 * Foto e horários de cada pessoa ficam na página dela, em Equipe.
 */
export default function MeuSitePage() {
  const [supabase] = useState(() => createClient())
  const business = useBusiness()
  const [dono, setDono] = useState<boolean | null>(null)

  useEffect(() => {
    let vivo = true
    ;(async () => {
      const m = await getMembershipFor(supabase, business.id)
      if (vivo) setDono(m?.role === 'owner')
    })()
    return () => { vivo = false }
  }, [supabase, business.id])

  return (
    <div className="px-4 py-4 max-w-3xl mx-auto pb-28">
      <div className="flex items-center gap-2 mb-6">
        <h1 className="text-3xl tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
          Meu site
        </h1>
        <AtalhoAjuda tela="/admin/configuracoes" />
      </div>
      {dono === null ? (
        <div className="flex items-center justify-center py-16">
          <span className="inline-block w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
        </div>
      ) : dono ? (
        <>
          <CapaDoSite />
          <ModoAgendamento />
          <RegrasAgendamento />
        </>
      ) : (
        <p className="rounded-xl p-6 text-center text-sm" style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-gray)' }}>
          Só o dono do negócio altera as configurações do site. A sua foto e os seus horários ficam em Equipe.
        </p>
      )}
    </div>
  )
}


/* ---------- Regras de agendamento pelo site ---------- */

const horas = (h: number) => (h === 1 ? '1 hora' : `${h} horas`)
const OPCOES_ANTECEDENCIA = [0, 30, 60, 120, 180, 360, 720, 1440, 2880, 4320].map((m) => ({
  valor: m,
  rotulo: m === 0 ? 'Sem antecedência' : m < 60 ? `${m} minutos` : m < 1440 ? horas(m / 60) : m === 1440 ? '1 dia' : `${m / 1440} dias`,
}))
const OPCOES_JANELA = [7, 14, 30, 60, 90].map((d) => ({ valor: d, rotulo: d === 7 ? '1 semana' : d === 14 ? '2 semanas' : `${d} dias` }))
const OPCOES_CANCELAR = [0, 1, 2, 3, 6, 12, 24, 48].map((h) => ({ valor: h, rotulo: h === 0 ? 'Até a hora do horário' : `${horas(h)} antes` }))

function RegrasAgendamento() {
  const [supabase] = useState(() => createClient())
  const router = useRouter()
  const business = useBusiness()
  const [regras, setRegras] = useState({
    antecedencia_minutos: business.antecedencia_minutos ?? 60,
    janela_dias: business.janela_dias ?? 30,
    cancelar_ate_horas: business.cancelar_ate_horas ?? 1,
  })
  const [salvando, setSalvando] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  async function alterar(campo: keyof typeof regras, valor: number) {
    const anterior = regras
    const novo = { ...regras, [campo]: valor }
    setRegras(novo)
    setSalvando(true)
    setMsg(null)
    const { error } = await supabase.from('businesses').update({ [campo]: valor }).eq('id', business.id)
    setSalvando(false)
    if (error) {
      setRegras(anterior)
      setMsg('Não foi possível salvar. Tente de novo.')
      return
    }
    setMsg('Salvo. Vale para os próximos agendamentos.')
    router.refresh()
  }

  const campos: { campo: keyof typeof regras; titulo: string; texto: string; opcoes: { valor: number; rotulo: string }[] }[] = [
    {
      campo: 'antecedencia_minutos',
      titulo: 'Antecedência mínima',
      texto: 'Quanto tempo antes o cliente precisa marcar. Procedimentos longos costumam pedir 1 dia.',
      opcoes: OPCOES_ANTECEDENCIA,
    },
    {
      campo: 'janela_dias',
      titulo: 'Agenda aberta até',
      texto: 'Até quantos dias à frente o site aceita agendamento.',
      opcoes: OPCOES_JANELA,
    },
    {
      campo: 'cancelar_ate_horas',
      titulo: 'Cliente cancela ou remarca até',
      texto: 'Depois desse prazo, só falando com vocês. A equipe sempre pode mudar pelo painel.',
      opcoes: OPCOES_CANCELAR,
    },
  ]

  return (
    <section className="mb-8">
      <h2 className="text-2xl mb-1 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
        Regras de agendamento
      </h2>
      <p className="text-xs mb-3" style={{ color: 'var(--color-gray)' }}>
        Valem para o que o cliente faz pelo site. Pelo painel, a equipe marca e muda a qualquer hora.
      </p>
      <div className="flex flex-col gap-2">
        {campos.map((c) => {
          // Mantém na lista um valor que não esteja entre as opções (definido antes por suporte)
          const opcoes = c.opcoes.some((o) => o.valor === regras[c.campo]) ? c.opcoes : [...c.opcoes, { valor: regras[c.campo], rotulo: String(regras[c.campo]) }]
          return (
            <label key={c.campo} className="rounded-xl p-4 block" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
              <span className="block text-sm font-semibold" style={{ color: 'var(--color-text)' }}>{c.titulo}</span>
              <span className="block text-xs mt-0.5 mb-2" style={{ color: 'var(--color-gray)' }}>{c.texto}</span>
              <select
                value={regras[c.campo]}
                onChange={(e) => alterar(c.campo, Number(e.target.value))}
                disabled={salvando}
                className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
                style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
              >
                {opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
              </select>
            </label>
          )
        })}
      </div>
      {msg && <p className="text-xs mt-2" style={{ color: msg.startsWith('Não') ? 'var(--color-error)' : 'var(--color-gray)' }}>{msg}</p>}
    </section>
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
              {propria && url === propria && (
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
