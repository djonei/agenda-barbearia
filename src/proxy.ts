import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

// Áreas de cada negócio que exigem login: /<negocio>/admin (menos o das demonstrações) e /<negocio>/meus-agendamentos
const PROTECTED = /^\/([a-z0-9-]+)\/(admin|meus-agendamentos)(\/|$)/

// Hosts da própria plataforma; qualquer outro é o domínio próprio de um negócio.
const PLATFORM_HOST = /(^|\.)meunegocio\.vip$|\.vercel\.app$|^localhost$|^127\.0\.0\.1$/
const domainCache = new Map<string, { slug: string | null; at: number }>()

/** Slug do negócio dono do domínio (cache de 5 minutos por instância). */
async function slugForDomain(host: string): Promise<string | null> {
  const hit = domainCache.get(host)
  if (hit && Date.now() - hit.at < 5 * 60_000) return hit.slug
  const bare = host.replace(/^www\./, '')
  const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/businesses?select=slug&status=neq.inactive&custom_domain=in.(${encodeURIComponent(bare)},${encodeURIComponent('www.' + bare)})&limit=1`
  let slug: string | null = null
  try {
    const res = await fetch(url, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } })
    if (res.ok) slug = ((await res.json()) as { slug: string }[])[0]?.slug ?? null
  } catch {
    slug = null
  }
  domainCache.set(host, { slug, at: Date.now() })
  return slug
}

const demoCache = new Map<string, { aberta: boolean; at: number }>()

/** Negócio em demonstração dentro do prazo: o painel dele abre sem login, só para ver (cache de 1 minuto). */
async function demoAberta(slug: string): Promise<boolean> {
  const hit = demoCache.get(slug)
  if (hit && Date.now() - hit.at < 60_000) return hit.aberta
  const url = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/businesses?select=status,demo_expires_at&slug=eq.${encodeURIComponent(slug)}&limit=1`
  let aberta = false
  try {
    const res = await fetch(url, { headers: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } })
    const b = res.ok ? ((await res.json()) as { status: string; demo_expires_at: string | null }[])[0] : undefined
    aberta = !!b && b.status === 'demo' && (!b.demo_expires_at || new Date(b.demo_expires_at) > new Date())
  } catch {
    aberta = false
  }
  demoCache.set(slug, { aberta, at: Date.now() })
  return aberta
}

export async function proxy(request: NextRequest) {
  // Domínio próprio do negócio: a raiz mostra o site dele (os demais caminhos já levam o slug).
  const host = (request.headers.get('host') ?? '').split(':')[0].toLowerCase()
  if (host && !PLATFORM_HOST.test(host) && request.nextUrl.pathname === '/') {
    const slug = await slugForDomain(host)
    if (slug) return NextResponse.rewrite(new URL(`/${slug}`, request.url))
  }

  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // Renova a sessão (cookies) em toda navegação
  const { data: { user } } = await supabase.auth.getUser()

  const { pathname, search } = request.nextUrl

  // /<negocio>/admin → /<negocio>/admin/agenda
  const adminRoot = pathname.match(/^\/([a-z0-9-]+)\/admin\/?$/)
  if (adminRoot) {
    return NextResponse.redirect(new URL(`/${adminRoot[1]}/admin/agenda`, request.url))
  }

  const prot = pathname.match(PROTECTED)
  if (prot && !user && !(prot[2] === 'admin' && await demoAberta(prot[1]))) {
    const url = new URL(`/${prot[1]}/login`, request.url)
    url.searchParams.set('next', pathname + search)
    return NextResponse.redirect(url)
  }

  return supabaseResponse
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|webmanifest)$).*)',
  ],
}
