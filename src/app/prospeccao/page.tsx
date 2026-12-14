import type { Metadata } from 'next'
import { createClient } from '@/lib/supabase/server'
import { PROSPECT_COLUMNS, type Prospect, type VisitaPlataforma, type VisitasNegocio } from '@/lib/prospeccao'
import Painel from './painel'

export const metadata: Metadata = {
  title: 'Prospecção | meunegocio.vip',
  robots: { index: false, follow: false },
}

export const dynamic = 'force-dynamic'

function Aviso({ titulo, texto, acao }: { titulo: string; texto: string; acao?: React.ReactNode }) {
  return (
    <main className="min-h-dvh flex items-center justify-center px-6" style={{ backgroundColor: '#f6f4f0', color: '#1c1917' }}>
      <div className="max-w-sm w-full rounded-2xl bg-white p-8 text-center shadow-sm border border-stone-200">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-stone-500 mb-2">meunegocio.vip</p>
        <h1 className="text-2xl font-semibold mb-2">{titulo}</h1>
        <p className="text-sm text-stone-600 mb-6">{texto}</p>
        {acao}
      </div>
    </main>
  )
}

/** Início do período do resumo de visitas (fora do componente: depende do relógio). */
function diasAtras(dias: number) {
  return new Date(Date.now() - dias * 86_400_000).toISOString()
}

export default async function ProspeccaoPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  if (!user) {
    return (
      <Aviso
        titulo="Prospecção"
        texto="Área restrita. Entre com a sua conta Google para continuar."
        acao={
          // Rota de servidor (OAuth), precisa de navegação completa
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          <a href="/auth/google?next=/prospeccao" className="inline-block w-full rounded-full bg-stone-900 px-6 py-3 text-sm font-semibold text-white">
            Entrar com Google
          </a>
        }
      />
    )
  }

  const { data, error } = await supabase.from('prospects').select(PROSPECT_COLUMNS)
  const prospects = (data ?? []) as unknown as Prospect[]

  if (error || prospects.length === 0) {
    return (
      <Aviso
        titulo="Acesso restrito"
        texto={`A conta ${user.email} não tem acesso a esta área.`}
        acao={
          // Rota de servidor (encerra a sessão e abre o login do Google)
          // eslint-disable-next-line @next/next/no-html-link-for-pages
          <a
            href={`/auth/sair?next=${encodeURIComponent('/auth/google?next=/prospeccao')}`}
            className="inline-block w-full rounded-full bg-stone-900 px-6 py-3 text-sm font-semibold text-white"
          >
            Entrar com outra conta
          </a>
        }
      />
    )
  }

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

  return <Painel inicial={prospects} visitas={visitas} plataforma={(plataforma ?? []) as VisitaPlataforma[]} />
}
