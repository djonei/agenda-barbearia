import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

// Áreas de cada negócio que exigem login: /<negocio>/admin e /<negocio>/meus-agendamentos
const PROTECTED = /^\/([a-z0-9-]+)\/(admin|meus-agendamentos)(\/|$)/

export async function proxy(request: NextRequest) {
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
  if (prot && !user) {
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
