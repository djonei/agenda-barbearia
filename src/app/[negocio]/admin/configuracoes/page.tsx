'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { useBusiness } from '@/components/business-context'
import { capasDaCategoria } from '@/lib/business'
import { getMembershipFor } from '@/lib/staff'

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
      <h1 className="text-3xl mb-6 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
        Meu site
      </h1>
      {dono === null ? (
        <div className="flex items-center justify-center py-16">
          <span className="inline-block w-6 h-6 border-2 border-current border-t-transparent rounded-full animate-spin" />
        </div>
      ) : dono ? (
        <>
          <CapaDoSite />
          <ModoAgendamento />
        </>
      ) : (
        <p className="rounded-xl p-6 text-center text-sm" style={{ backgroundColor: 'var(--color-surface)', color: 'var(--color-gray)' }}>
          Só o dono do negócio altera as configurações do site. A sua foto e os seus horários ficam em Equipe.
        </p>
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
