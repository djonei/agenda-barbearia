import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { tenantPath } from '@/lib/business'
import { getBusiness } from '@/lib/business-server'
import { getMembershipFor } from '@/lib/staff'
import Link from 'next/link'
import { formatPrice } from '@/lib/slots'
import type { Barber, CatalogoServico, Service } from '@/lib/types'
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
  // Com mais de um profissional, o cliente também pode começar pelo serviço
  const { data: catalogoRes } = barberList.length > 1
    ? await supabase.from('catalogo_servicos').select('*').eq('business_id', business.id).eq('active', true).order('position').order('name')
    : { data: [] }
  const porServico = ((catalogoRes || []) as CatalogoServico[])
    .map((c) => ({ c, vinculos: serviceList.filter((s) => s.catalogo_id === c.id) }))
    .filter((x) => x.vinculos.length > 0)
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

        {porServico.length > 0 && (
          <div className="mt-10">
            <h2 className="text-3xl tracking-wide text-center" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
              Ou escolha pelo serviço
            </h2>
            <p className="text-xs text-center mt-1 mb-4" style={{ color: 'var(--color-gray)' }}>
              Veja quem faz e os horários livres de todos.
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {porServico.map(({ c, vinculos }) => {
                const precos = vinculos.map((v) => v.price)
                const min = Math.min(...precos)
                return (
                  <Link
                    key={c.id}
                    href={tenantPath(business.slug, `/agendar?servico=${c.id}`)}
                    className="rounded-xl px-4 py-3 flex items-center justify-between gap-3"
                    style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold truncate" style={{ color: 'var(--color-text)' }}>{c.name}</span>
                      <span className="block text-xs" style={{ color: 'var(--color-gray)' }}>
                        {c.duration_minutes} min · {vinculos.length === barberList.length ? 'todos fazem' : vinculos.length === 1 ? '1 faz' : `${vinculos.length} fazem`}
                      </span>
                    </span>
                    <span className="text-sm font-semibold shrink-0" style={{ color: 'var(--color-accent)' }}>
                      {Math.max(...precos) > min ? `a partir de ${formatPrice(min)}` : formatPrice(min)}
                    </span>
                  </Link>
                )
              })}
            </div>
          </div>
        )}
      </section>

      <SiteFooter />
    </main>
  )
}
