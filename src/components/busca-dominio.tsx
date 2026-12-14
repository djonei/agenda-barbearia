'use client'

import { useState } from 'react'
import { whatsappLink } from '@/lib/plans'
import type { Consulta } from '@/lib/dominio'

const TEXTO: Record<Consulta['situacao'], string> = {
  livre: 'disponível',
  ocupado: 'já tem dono',
  indisponivel: 'não pode ser registrado agora',
  erro: 'não deu para consultar',
}

export default function BuscaDominio({ negocio, ramo }: { negocio: string; ramo: string }) {
  const [texto, setTexto] = useState('')
  const [buscando, setBuscando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [resultado, setResultado] = useState<{ principal: Consulta; alternativas: Consulta[] } | null>(null)

  async function buscar(e: React.FormEvent) {
    e.preventDefault()
    if (!texto.trim()) return
    setBuscando(true)
    setErro(null)
    setResultado(null)
    try {
      const res = await fetch(`/api/dominio?nome=${encodeURIComponent(texto)}&ramo=${encodeURIComponent(ramo)}`)
      const data = await res.json()
      if (!res.ok) setErro(data.erro ?? 'Não foi possível consultar agora.')
      else setResultado(data)
    } catch {
      setErro('Não foi possível consultar agora. Verifique a internet e tente de novo.')
    }
    setBuscando(false)
  }

  const quero = (d: string) => whatsappLink(`Olá! Sou da ${negocio} e quero o endereço www.${d} para o meu site.`)

  return (
    <div className="mt-5 pt-5" style={{ borderTop: '1px solid var(--color-border)' }}>
      <p className="text-sm font-semibold mb-3" style={{ color: 'var(--color-text)' }}>Quer outro nome? Digite e veja se está livre:</p>
      <form onSubmit={buscar} className="flex gap-2">
        <div className="flex min-w-0 flex-1 items-center rounded-xl px-3" style={{ backgroundColor: 'var(--color-surface-2)', border: '1px solid var(--color-border)' }}>
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="nome do seu negócio"
            aria-label="Nome desejado para o site"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={60}
            className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none"
            style={{ color: 'var(--color-text)' }}
          />
          <span className="shrink-0 text-sm" style={{ color: 'var(--color-gray)' }}>.com.br</span>
        </div>
        <button
          type="submit"
          disabled={buscando || !texto.trim()}
          className="shrink-0 rounded-xl px-4 text-sm font-semibold disabled:opacity-60"
          style={{ backgroundColor: 'var(--color-primary)', color: 'var(--color-on-primary)' }}
        >
          {buscando ? '...' : 'Ver'}
        </button>
      </form>

      {erro && <p role="alert" className="mt-3 text-sm" style={{ color: 'var(--color-error)' }}>{erro}</p>}

      {resultado && (
        <div className="mt-3 flex flex-col gap-2" aria-live="polite">
          <Linha c={resultado.principal} href={resultado.principal.situacao === 'livre' ? quero(resultado.principal.dominio) : null} />
          {resultado.principal.situacao !== 'livre' && resultado.principal.situacao !== 'erro' && (
            resultado.alternativas.length > 0 ? (
              <>
                <p className="mt-1 text-xs" style={{ color: 'var(--color-gray)' }}>Estas variações estão livres:</p>
                {resultado.alternativas.map((a) => <Linha key={a.dominio} c={a} href={quero(a.dominio)} />)}
              </>
            ) : (
              <p className="mt-1 text-xs" style={{ color: 'var(--color-gray)' }}>Tente outra combinação, como o nome com o bairro ou o ramo.</p>
            )
          )}
        </div>
      )}
    </div>
  )
}

function Linha({ c, href }: { c: Consulta; href: string | null }) {
  const livre = c.situacao === 'livre'
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 rounded-xl px-4 py-3" style={{ backgroundColor: 'var(--color-surface-2)' }}>
      <div className="min-w-0">
        <p className="font-semibold [overflow-wrap:anywhere]" style={{ color: 'var(--color-text)', opacity: livre ? 1 : 0.6 }}>
          www.<wbr />{c.dominio.replace(/\.com\.br$/, '')}<wbr />.com.br
        </p>
        <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: livre ? 'var(--color-primary)' : 'var(--color-gray)' }}>
          {TEXTO[c.situacao]}
        </p>
      </div>
      {href && (
        <a href={href} target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold" style={{ border: '1.5px solid var(--color-primary)', color: 'var(--color-primary)' }}>
          Quero este nome
        </a>
      )}
    </div>
  )
}
