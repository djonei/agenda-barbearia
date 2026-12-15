import { createClient } from '@/lib/supabase/server'
import { notFound, redirect } from 'next/navigation'
import { tenantPath } from '@/lib/business'
import { getBusiness } from '@/lib/business-server'
import { getMembershipFor } from '@/lib/staff'
import type { Barber } from '@/lib/types'
import { cssTemaAdmin, SCRIPT_TEMA } from '@/lib/tema-painel'
import type { Viewport } from 'next'
import AdminShell, { type AdminUser } from './admin-shell'

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#faf6f3' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
}

export default async function AdminLayout({
  children,
  params,
}: {
  children: React.ReactNode
  params: Promise<{ negocio: string }>
}) {
  const { negocio } = await params
  const business = await getBusiness(negocio)
  if (!business) notFound()

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect(tenantPath(business.slug, `/login?next=${encodeURIComponent(tenantPath(business.slug, '/admin/agenda'))}`))

  const membership = await getMembershipFor(supabase, business.id)
  if (!membership) redirect(tenantPath(business.slug, '/acesso-negado'))

  let barber: Barber | null = null
  if (membership.barber_id) {
    const { data } = await supabase.from('barbers').select('*').eq('id', membership.barber_id).maybeSingle()
    barber = (data as Barber) ?? null
  }

  const meta = (user.user_metadata || {}) as { full_name?: string; name?: string }
  const me: AdminUser = {
    name: barber?.name || meta.full_name || meta.name || user.email?.split('@')[0] || 'Equipe',
    email: user.email || '',
    avatarUrl: barber?.avatar_url ?? null,
    suporte: membership.suporte,
  }

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      <style dangerouslySetInnerHTML={{ __html: cssTemaAdmin(business) }} />
      <AdminShell me={me}>{children}</AdminShell>
    </>
  )
}
