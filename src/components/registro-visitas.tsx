'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

export type Aparelho = 'celular' | 'tablet' | 'computador'

const CHAVE_VISITANTE = 'mnv:visitante'
const CHAVE_ORIGEM = 'mnv:origem'
/** Marca o navegador de quem é da casa (você ou a equipe de um negócio): dali em diante, nada conta. */
export const CHAVE_INTERNO = 'mnv:interno'

/** Áreas internas: abrir qualquer uma marca o navegador como interno. */
const AREA_INTERNA = /^\/(prospeccao|clientes|[a-z0-9-]+\/admin)(\/|$)/

/** Só o domínio de verdade conta: prévias da Vercel e desenvolvimento local ficam fora. */
export function ehSiteOficial(hostname: string): boolean {
  return !/(\.vercel\.app|^localhost|^127\.0\.0\.1)$/i.test(hostname) && hostname.includes('.')
}

/** Robôs, prévias de link (WhatsApp, Facebook) e navegadores automatizados. */
export function ehRobo(userAgent: string, webdriver: boolean): boolean {
  if (webdriver) return true
  return /bot|crawl|spider|slurp|headless|lighthouse|pagespeed|facebookexternalhit|meta-externalagent|whatsapp|telegram|vercel|preview|playwright|puppeteer|phantom|prerender/i.test(
    userAgent
  )
}

export function detectarAparelho(userAgent: string): Aparelho {
  if (/iPad|Tablet|PlayBook|Silk|Android(?!.*Mobile)/i.test(userAgent)) return 'tablet'
  if (/Mobi|iPhone|iPod|Android/i.test(userAgent)) return 'celular'
  return 'computador'
}

/**
 * De onde a pessoa veio: ?ref= (selo do rodapé dos sites), utm_source, ou o domínio
 * que a mandou para cá. Nulo é acesso direto (digitou, favorito, app sem referrer).
 */
export function detectarOrigem(search: string, referrer: string, hostAtual: string): string | null {
  const params = new URLSearchParams(search)
  const ref = params.get('ref')?.trim().toLowerCase()
  if (ref) return `ref:${ref}`.slice(0, 100)
  const utm = params.get('utm_source')?.trim().toLowerCase()
  if (utm) return utm.slice(0, 100)
  if (!referrer) return null
  try {
    const host = new URL(referrer).hostname.replace(/^www\./, '').toLowerCase()
    if (!host || host === hostAtual.replace(/^www\./, '').toLowerCase()) return null
    return host.slice(0, 100)
  } catch {
    return null
  }
}

function marcarInterno() {
  try {
    window.localStorage.setItem(CHAVE_INTERNO, '1')
  } catch {}
}

function navegadorInterno(): boolean {
  try {
    return window.localStorage.getItem(CHAVE_INTERNO) === '1'
  } catch {
    return false
  }
}

/** UUID aleatório guardado no navegador. Não diz quem a pessoa é. */
function visitanteId(): string {
  try {
    const salvo = window.localStorage.getItem(CHAVE_VISITANTE)
    if (salvo && /^[0-9a-f-]{36}$/i.test(salvo)) return salvo
    const novo = crypto.randomUUID()
    window.localStorage.setItem(CHAVE_VISITANTE, novo)
    return novo
  } catch {
    return crypto.randomUUID()
  }
}

/** O referrer e o ?ref só existem na página de entrada: as seguintes herdam a origem. */
function origemDaSessao(): string | null {
  try {
    const salva = window.sessionStorage.getItem(CHAVE_ORIGEM)
    if (salva !== null) return salva || null
    const origem = detectarOrigem(window.location.search, document.referrer, window.location.hostname)
    window.sessionStorage.setItem(CHAVE_ORIGEM, origem ?? '')
    return origem
  } catch {
    return detectarOrigem(window.location.search, document.referrer, window.location.hostname)
  }
}

/**
 * Conta uma visita a cada troca de página. Não desenha nada.
 * `slug` = negócio do site; nulo nas páginas da plataforma. O caminho é gravado sem o
 * prefixo do negócio ("/como-funciona", não "/slug/como-funciona"), igual em domínio próprio.
 */
export default function RegistroDeVisitas({ slug }: { slug: string | null }) {
  const pathname = usePathname() ?? ''

  useEffect(() => {
    if (AREA_INTERNA.test(pathname)) {
      marcarInterno()
      return
    }
    // Link aberto pelo painel de prospecção (?interno=1): marca o aparelho e tira o sinal
    // do endereço, para ele não ir junto se o link for copiado da barra.
    const params = new URLSearchParams(window.location.search)
    if (params.get('interno') === '1') {
      marcarInterno()
      params.delete('interno')
      const resto = params.toString()
      window.history.replaceState(window.history.state, '', `${window.location.pathname}${resto ? `?${resto}` : ''}${window.location.hash}`)
      return
    }
    if (navegadorInterno()) return
    if (!ehSiteOficial(window.location.hostname)) return
    if (ehRobo(navigator.userAgent, navigator.webdriver === true)) return

    let caminho = pathname
    if (slug && (caminho === `/${slug}` || caminho.startsWith(`/${slug}/`))) caminho = caminho.slice(slug.length + 1) || '/'

    createClient()
      .rpc('registrar_visita', {
        p_slug: slug,
        p_path: caminho,
        p_visitante: visitanteId(),
        p_origem: origemDaSessao(),
        p_aparelho: detectarAparelho(navigator.userAgent),
      })
      .then(
        ({ data }) => {
          // Logado como você ou como equipe do negócio: este navegador deixa de contar
          if (data === 'interno') marcarInterno()
        },
        () => undefined
      )
  }, [pathname, slug])

  return null
}
