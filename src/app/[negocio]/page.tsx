import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { tenantPath } from '@/lib/business'
import { getBusiness } from '@/lib/business-server'
import { getMembershipFor } from '@/lib/staff'
import type { Barber, Service } from '@/lib/types'
import UserMenu from '@/components/user-menu'
import SiteFooter from '@/components/site-footer'
import BusinessLogo from '@/components/business-logo'
import BarberCard from './barber-card'

/** Faixa de foto no topo, atrás da logo e do título, que se dissolve na cor lisa da página. */
function CapaDoTopo({ url, clara }: { url: string; clara: boolean }) {
  // Fotos claras já dão contraste ao texto escuro: no tema claro o véu é mais leve
  const [topo, meio] = clara ? [15, 35] : [40, 62]
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[400px] overflow-hidden sm:h-[460px]">
      <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url("${url.replace(/"/g, '')}")` }} />
      <div
        className="absolute inset-0"
        style={{
          background:
            `linear-gradient(to bottom, color-mix(in srgb, var(--color-bg) ${topo}%, transparent) 0%, color-mix(in srgb, var(--color-bg) ${meio}%, transparent) 50%, var(--color-bg) 100%)`,
        }}
      />
    </div>
  )
}

export default async function BusinessHomePage({
  params,
  searchParams,
}: {
  params: Promise<{ negocio: string }>
  searchParams: Promise<{ bypass?: string }>
}) {
  const { negocio } = await params
  const { bypass } = await searchParams
  const business = await getBusiness(negocio)
  if (!business) notFound()

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  let isStaff = false
  if (user) {
    isStaff = !!(await getMembershipFor(supabase, business.id))
    // A equipe vai direto para o painel, a não ser que venha pelo link "ver como cliente"
    if (isStaff && bypass !== '1') redirect(tenantPath(business.slug, '/admin/agenda'))
  }

  const { data: barbers } = await supabase
    .from('barbers')
    .select('*')
    .eq('business_id', business.id)
    .eq('active', true)
    .not('slug', 'is', null)
    .order('name')

  const barberList = (barbers || []) as Barber[]
  const { data: services } = barberList.length
    ? await supabase
        .from('services')
        .select('*')
        .in('barber_id', barberList.map((b) => b.id))
        .eq('active', true)
        .order('price')
    : { data: [] }
  const serviceList = (services || []) as Service[]
  // Sobre a foto da capa, um halo na cor do fundo garante a leitura do título e do subtítulo
  const sombra = business.background_url ? '0 0 14px var(--color-bg), 0 0 4px var(--color-bg)' : undefined

  return (
    <main className="relative isolate min-h-dvh flex flex-col">
      {business.background_url && <CapaDoTopo url={business.background_url} clara={business.theme === 'light'} />}
      <header className="w-full max-w-3xl mx-auto px-4 pt-3">
        <div className="flex justify-end">
          <UserMenu isBarber={isStaff} />
        </div>
        <div className="flex justify-center pt-4">
          <BusinessLogo align="center" />
        </div>
      </header>

      <section className="px-4 pt-8 pb-6 max-w-3xl mx-auto w-full text-center">
        <h1
          className="text-5xl mb-2 tracking-wide"
          style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)', textShadow: sombra }}
        >
          Agende seu horário
        </h1>
        <p className="text-sm" style={{ color: 'var(--color-gray)', textShadow: sombra }}>
          {business.tagline ? `${business.tagline.replace(/[.!?…\s]+$/, '')}. ` : ''}{barberList.length > 1 ? 'Escolha com quem você quer ser atendido.' : 'Escolha o serviço para começar.'}
        </p>
      </section>

      <section className="flex-1 px-4 pb-12 max-w-3xl mx-auto w-full">
        <div className={barberList.length === 1 ? 'mx-auto grid max-w-md gap-4' : 'grid gap-4 sm:grid-cols-2'}>
          {barberList.map((barber) => (
            <BarberCard
              key={barber.id}
              barber={barber}
              services={serviceList.filter((s) => s.barber_id === barber.id)}
              sozinho={barberList.length === 1}
            />
          ))}
        </div>
      </section>

      <SiteFooter />
    </main>
  )
}
