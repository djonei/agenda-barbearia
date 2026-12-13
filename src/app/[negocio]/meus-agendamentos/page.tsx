import { createClient } from '@/lib/supabase/server'
import { notFound, redirect } from 'next/navigation'
import { tenantPath } from '@/lib/business'
import { getBusiness } from '@/lib/business-server'
import type { Appointment } from '@/lib/types'
import AppointmentsList from './appointments-list'

export default async function MeusAgendamentosPage({ params }: { params: Promise<{ negocio: string }> }) {
  const { negocio } = await params
  const business = await getBusiness(negocio)
  if (!business) notFound()
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect(tenantPath(business.slug, `/login?next=${encodeURIComponent(tenantPath(business.slug, '/meus-agendamentos'))}`))

  const { data: appointments } = await supabase
    .from('appointments')
    .select('*, service:services(*), barber:barbers!inner(*)')
    .eq('client_id', user.id)
    .eq('barber.business_id', business.id)
    .order('date', { ascending: false })
    .order('start_time', { ascending: false })

  return (
    <AppointmentsList appointments={(appointments || []) as Appointment[]} />
  )
}
