import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { PROSPECT_COLUMNS, type Prospect, type VisitaPlataforma, type VisitasNegocio } from '@/lib/prospeccao'
import Painel, { type FiltrosDaUrl } from './painel'
import { PedirLogin, SemAcesso } from '@/components/admin-plataforma'

export const metadata: Metadata = {
  title: 'Prospecção | meunegocio.vip',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'


/** Início do período do resumo de visitas (fora do componente: depende do relógio). */
function diasAtras(dias: number) {
  return new Date(Date.now() - dias * 86_400_000).toISOString()
}

export default async function ProspeccaoPage({ searchParams }: { searchParams: Promise<FiltrosDaUrl> }) {
  const { filtro, sub, ramo, abriram } = await searchParams
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) return <PedirLogin titulo="Prospecção" voltarPara="/prospeccao" />

  const { data, error } = await supabase.from('prospects').select(PROSPECT_COLUMNS)
  const prospects = (data ?? []) as unknown as Prospect[]

  if (error || prospects.length === 0) return <SemAcesso email={user.email} voltarPara="/prospeccao" />

  const desde = diasAtras(30)
  const [{ data: porNegocio }, { data: plataforma }] = await Promise.all([
    supabase.rpc('visitas_por_negocio'),
    supabase
      .from('page_views')
      .select('created_at, visitor, path, origin, device')
      .is('business_id', null)
      .gte('created_at', desde)
      .order('created_at', { ascending: false })
      .limit(5000),
  ])
  const visitas = Object.fromEntries(((porNegocio ?? []) as VisitasNegocio[]).map((v) => [v.slug, v]))

  return <Painel
      inicial={prospects}
      visitas={visitas}
      plataforma={(plataforma ?? []) as VisitaPlataforma[]}
      url={{ filtro, sub, ramo, abriram }}
    />
}
