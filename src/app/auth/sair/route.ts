import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { safeNextPath } from '@/lib/safe-redirect'

/** Encerra a sessão e segue para `next` (só caminhos internos). Usado para trocar de conta. */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const next = safeNextPath(searchParams.get('next'), '/')
  const supabase = await createClient()
  await supabase.auth.signOut()
  return NextResponse.redirect(`${origin}${next}`)
}
