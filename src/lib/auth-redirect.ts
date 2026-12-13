import type { SupabaseClient } from '@supabase/supabase-js'
import { getMemberships } from '@/lib/staff'

/** Primeiro segmento do caminho = slug do negócio ("/loja/agendar/x" → "loja"). */
export function tenantFromPath(path: string): string | null {
  const seg = path.split('?')[0].split('/').filter(Boolean)[0]
  return seg && /^[a-z0-9-]+$/.test(seg) ? seg : null
}

export function loginErrorPath(next: string): string {
  const t = tenantFromPath(next)
  return t ? `/${t}/login?error=auth` : '/'
}

/**
 * Depois do login: equipe do negócio vai ao painel; cliente é registrado e volta para `next`.
 */
export async function postLoginPath(supabase: SupabaseClient, next: string): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser()
  if (!user?.email) return next

  const memberships = await getMemberships(supabase)
  if (memberships.length > 0) {
    const tenant = tenantFromPath(next)
    const match = memberships.find((m) => m.business_slug === tenant) ?? memberships[0]
    return `/${match.business_slug}/admin/agenda`
  }

  await supabase.from('clients').upsert(
    {
      id: user.id,
      name: user.user_metadata?.full_name || user.email,
      email: user.email,
      avatar_url: user.user_metadata?.avatar_url || null,
    },
    { onConflict: 'id' }
  )
  return next
}
