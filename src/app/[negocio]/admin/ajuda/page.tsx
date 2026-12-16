'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useBusiness, useTenantHref } from '@/components/business-context'
import { AssistenteAjuda } from '@/components/admin/assistente-ajuda'
import { ARTIGOS } from '@/conteudo/ajuda'
import { buscarAjuda } from '@/lib/ajuda/busca'
import { podeVer } from '@/lib/ajuda/tipos'
import { usePerfilAjuda } from './perfil'

/**
 * Central de Ajuda: busca por qualquer dúvida (responde com as perguntas frequentes e os trechos dos artigos)
 * e, sem busca, a lista de artigos, um por tela do painel. O assistente (IA) responde a dúvida escrita do jeito
 * da pessoa, com base nos mesmos artigos.
 */
export default function AjudaPage() {
  const tenantHref = useTenantHref()
  const business = useBusiness()
  const perfil = usePerfilAjuda()
  const [busca, setBusca] = useState('')
  /** Conversa com o assistente aberta, com a pergunta que veio da busca (vazia: abre sem pergunta) */
  const [assistente, setAssistente] = useState<string | null>(null)
  const termo = busca.trim()
  const resultados = useMemo(() => (termo ? buscarAjuda(termo, ARTIGOS, perfil) : []), [termo, perfil])
  const artigos = ARTIGOS.filter((a) => podeVer(a.perfis, perfil))
  const link = (slug: string, secao?: string) => tenantHref(`/admin/ajuda/${slug}${secao ? `#${secao}` : ''}`)

  return (
    <div className="px-4 py-4 max-w-3xl mx-auto pb-28">
      <h1 className="text-3xl tracking-wide mb-4" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
        Ajuda
      </h1>

      {assistente !== null ? (
        <AssistenteAjuda businessId={business.id} perguntaInicial={assistente} aoFechar={() => setAssistente(null)} />
      ) : (
      <>
      <div className="relative mb-5">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--color-gray)" strokeWidth="2" strokeLinecap="round" aria-hidden
          className="absolute left-4 top-1/2 -translate-y-1/2">
          <circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3" />
        </svg>
        <input
          type="search"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Qual é a sua dúvida? Ex.: como remarcar um cliente"
          aria-label="Buscar na ajuda"
          className="w-full rounded-xl pl-11 pr-4 py-3.5 text-sm outline-none min-h-[52px]"
          style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-text)' }}
        />
      </div>

      <button
        type="button"
        onClick={() => setAssistente(termo)}
        className="w-full flex items-center gap-3 rounded-xl px-4 py-3.5 mb-5 text-left min-h-[52px]"
        style={{ backgroundColor: 'color-mix(in srgb, var(--color-primary) 12%, var(--color-surface))', border: '1px solid var(--color-primary)' }}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="var(--color-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
          <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" /><path d="M19 17l.8 2.2L22 20l-2.2.8L19 23l-.8-2.2L16 20l2.2-.8z" />
        </svg>
        <span className="flex-1">
          <span className="block text-sm font-semibold" style={{ color: 'var(--color-text)' }}>
            {termo ? `Perguntar ao assistente: “${termo}”` : 'Pergunte ao assistente'}
          </span>
          <span className="block text-xs mt-0.5" style={{ color: 'var(--color-gray)' }}>
            Escreva a dúvida do seu jeito e receba a resposta com base nesta ajuda.
          </span>
        </span>
      </button>

      {termo ? (
        resultados.length === 0 ? (
          <div className="rounded-xl p-6 text-center text-sm" style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)', color: 'var(--color-gray)' }}>
            Não encontramos nada sobre isso. Tente com outras palavras ou veja os assuntos abaixo.
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {resultados.map((r) => (
              <li key={`${r.tipo}-${r.artigo.slug}-${r.secao ?? ''}-${r.titulo}`}>
                <Link
                  href={link(r.artigo.slug, r.secao)}
                  className="block rounded-xl px-4 py-3.5 transition-colors"
                  style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
                >
                  <p className="text-[10px] uppercase tracking-wide font-semibold mb-1" style={{ color: 'var(--color-accent)' }}>
                    {r.artigo.titulo}
                  </p>
                  <p className="text-sm font-semibold" style={{ color: 'var(--color-text)' }}>{r.titulo}</p>
                  <p className="text-sm mt-1 leading-relaxed" style={{ color: 'var(--color-gray)' }}>{r.texto}</p>
                </Link>
              </li>
            ))}
          </ul>
        )
      ) : null}

      {(!termo || resultados.length === 0) && (
        <div className={`grid gap-2 sm:grid-cols-2 ${termo ? 'mt-5' : ''}`}>
          {artigos.map((a) => (
            <Link
              key={a.slug}
              href={link(a.slug)}
              className="rounded-xl px-4 py-4 transition-colors"
              style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
            >
              <p className="text-base font-semibold" style={{ color: 'var(--color-text)' }}>{a.titulo}</p>
              <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--color-gray)' }}>{a.resumo}</p>
            </Link>
          ))}
        </div>
      )}
      </>
      )}
    </div>
  )
}
