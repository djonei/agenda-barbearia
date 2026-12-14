import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { safeNextPath } from '@/lib/safe-redirect'
import { loginErrorPath, postLoginPath } from '@/lib/auth-redirect'

// Retorno do link de confirmação de e-mail (cadastro com senha)
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  const next = safeNextPath(searchParams.get('next'), '/')

  if (code) {
    const supabase = await createClient()
    const { error } = await supabase.auth.exchangeCodeForSession(code)
    if (!error) {
      // Link de "esqueci a senha": vai direto para a tela de nova senha, mesmo quem é da equipe
      if (/^\/[a-z0-9-]+\/nova-senha$/.test(next)) return NextResponse.redirect(`${origin}${next}`)
      return NextResponse.redirect(`${origin}${await postLoginPath(supabase, next)}`)
    }
  }

  return NextResponse.redirect(`${origin}${loginErrorPath(next)}`)
}
