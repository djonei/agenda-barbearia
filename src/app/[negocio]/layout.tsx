import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { isDemo, isDemoExpired, mostraFaixaDemo, themeCss } from '@/lib/business'
import { SITE_URL } from '@/lib/plans'
import { getBusiness } from '@/lib/business-server'
import { BusinessProvider } from '@/components/business-context'
import DemoBanner from '@/components/demo-banner'
import RegistroDeVisitas from '@/components/registro-visitas'

interface Props {
  children: React.ReactNode
  params: Promise<{ negocio: string }>
}

export async function generateMetadata({ params }: { params: Promise<{ negocio: string }> }): Promise<Metadata> {
  const { negocio } = await params
  const b = await getBusiness(negocio)
  if (!b) return { title: 'Página não encontrada', robots: { index: false } }

  const description =
    b.description || b.tagline || `Agende seu horário na ${b.name}${b.city ? `, em ${b.city}` : ''}.`

  return {
    metadataBase: new URL(SITE_URL),
    title: { default: b.name, template: `%s | ${b.name}` },
    description,
    // Demonstrações nunca aparecem no Google
    robots: isDemo(b) ? { index: false, follow: false, nocache: true } : undefined,
    manifest: `/${b.slug}/manifest.webmanifest`,
    icons: {
      icon: [{ url: `/${b.slug}/app-icon?s=64`, sizes: '64x64', type: 'image/png' }],
      apple: [{ url: `/${b.slug}/app-icon?s=180`, sizes: '180x180', type: 'image/png' }],
    },
    openGraph: {
      title: b.name,
      description,
      siteName: b.name,
      locale: 'pt_BR',
      type: 'website',
    },
  }
}

export default async function BusinessLayout({ children, params }: Props) {
  const { negocio } = await params
  const business = await getBusiness(negocio)
  if (!business) notFound()

  if (isDemoExpired(business)) {
    return (
      <main className="min-h-dvh flex items-center justify-center px-6 text-center">
        <div className="max-w-sm">
          <h1 className="text-3xl mb-3" style={{ fontFamily: 'var(--font-heading)' }}>Demonstração encerrada</h1>
          <p className="text-sm" style={{ color: 'var(--color-gray)' }}>
            Esta página era uma demonstração e não está mais disponível.
          </p>
        </div>
      </main>
    )
  }

  return (
    <BusinessProvider business={business}>
      <style dangerouslySetInnerHTML={{ __html: themeCss(business) }} />
      {mostraFaixaDemo(business) && <DemoBanner />}
      <RegistroDeVisitas slug={business.slug} />
      {children}
    </BusinessProvider>
  )
}
