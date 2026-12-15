import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getBusiness } from '@/lib/business-server'
import type { MeuHorario } from '@/lib/agenda-cliente'
import type { BarberSchedule } from '@/lib/types'
import MeuHorarioView from './meu-horario'

export const metadata: Metadata = { title: 'Meu horário', robots: { index: false, follow: false } }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default async function MeuHorarioPage({ params }: { params: Promise<{ negocio: string; token: string }> }) {
  const { negocio, token } = await params
  const business = await getBusiness(negocio)
  if (!business || !UUID.test(token)) notFound()
  const supabase = await createClient()

  const { data } = await supabase.rpc('agendamento_por_token', { p_token: token })
  const horario = data as MeuHorario | null
  if (!horario || horario.negocio !== business.slug) notFound()

  const { data: schedules } = await supabase
    .from('barber_schedules')
    .select('*')
    .eq('barber_id', horario.profissional.id)
    .eq('active', true)

  return <MeuHorarioView token={token} inicial={horario} schedules={(schedules || []) as BarberSchedule[]} />
}
