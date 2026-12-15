import Link from 'next/link'
import Image from 'next/image'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { tenantPath } from '@/lib/business'
import { getBusiness } from '@/lib/business-server'
import { formatPrice } from '@/lib/slots'
import type { Barber, BarberSchedule, CatalogoServico, Service } from '@/lib/types'
import BookingFlow, { type OpcaoProfissional } from './[slug]/booking-flow'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Agendar pelo serviço: escolhe com quem (ou "qualquer profissional") e segue para data e horário. */
export default async function AgendarPorServicoPage({
  params,
  searchParams,
}: {
  params: Promise<{ negocio: string }>
  searchParams: Promise<{ servico?: string; com?: string }>
}) {
  const { negocio } = await params
  const { servico, com } = await searchParams
  const business = await getBusiness(negocio)
  if (!business) notFound()
  if (!servico || !UUID.test(servico)) redirect(tenantPath(business.slug))
  const supabase = await createClient()

  const { data: cat } = await supabase
    .from('catalogo_servicos').select('*').eq('id', servico).eq('business_id', business.id).eq('active', true).maybeSingle()
  if (!cat) notFound()
  const catalogo = cat as CatalogoServico

  const { data: links } = await supabase
    .from('services')
    .select('*, barber:barbers!inner(*)')
    .eq('catalogo_id', catalogo.id)
    .eq('active', true)
    .eq('barber.active', true)
    .not('barber.slug', 'is', null)
  const vinculos = ((links || []) as (Service & { barber: Barber })[]).sort((a, b) => a.barber.name.localeCompare(b.barber.name))
  if (vinculos.length === 0) notFound()

  // Só uma pessoa faz: vai direto para a agenda dela
  if (vinculos.length === 1) redirect(tenantPath(business.slug, `/agendar/${vinculos[0].barber.slug}?service=${vinculos[0].id}`))

  if (com === 'qualquer') {
    const { data: schedules } = await supabase
      .from('barber_schedules').select('*').in('barber_id', vinculos.map((v) => v.barber_id)).eq('active', true)
    const lista = (schedules || []) as BarberSchedule[]
    const opcoes: OpcaoProfissional[] = vinculos.map(({ barber, ...service }) => ({
      barber,
      service: service as Service,
      schedules: lista.filter((s) => s.barber_id === barber.id),
    }))
    return <BookingFlow barber={opcoes[0].barber} services={[]} schedules={[]} qualquer={opcoes} />
  }

  const precos = vinculos.map((v) => v.price)
  const minimo = Math.min(...precos)
  const rotulo = business.staff_label.toLowerCase()

  return (
    <main className="min-h-dvh px-4 py-6 max-w-lg mx-auto">
      <Link href={tenantPath(business.slug)} className="text-sm" style={{ color: 'var(--color-gray)' }}>← {business.name}</Link>
      <h1 className="text-4xl mt-3 tracking-wide" style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}>
        {catalogo.name}
      </h1>
      <p className="text-sm mt-1" style={{ color: 'var(--color-gray)' }}>
        {Math.max(...precos) > minimo ? `a partir de ${formatPrice(minimo)}` : formatPrice(minimo)} · {catalogo.duration_minutes} min
      </p>
      {catalogo.description && <p className="text-sm mt-3" style={{ color: 'var(--color-text)' }}>{catalogo.description}</p>}

      <h2 className="text-xs font-semibold mt-6 mb-3 uppercase tracking-wider" style={{ color: 'var(--color-gray)' }}>
        Com quem?
      </h2>
      <div className="flex flex-col gap-3">
        <Link
          href={tenantPath(business.slug, `/agendar?servico=${catalogo.id}&com=qualquer`)}
          className="rounded-xl p-4 flex items-center gap-4"
          style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-primary)' }}
        >
          <span className="w-12 h-12 rounded-full flex items-center justify-center shrink-0" style={{ backgroundColor: 'var(--color-surface-2)', color: 'var(--color-accent)' }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
          </span>
          <span className="flex-1">
            <span className="block font-semibold" style={{ color: 'var(--color-text)' }}>Qualquer {rotulo}</span>
            <span className="block text-xs" style={{ color: 'var(--color-gray)' }}>Mostra os horários livres de todos</span>
          </span>
        </Link>
        {vinculos.map((v) => (
          <Link
            key={v.id}
            href={tenantPath(business.slug, `/agendar/${v.barber.slug}?service=${v.id}`)}
            className="rounded-xl p-4 flex items-center gap-4"
            style={{ backgroundColor: 'var(--color-surface)', border: '1px solid var(--color-border)' }}
          >
            <span
              className="w-12 h-12 rounded-full overflow-hidden flex items-center justify-center shrink-0 font-bold"
              style={{ border: '2px solid var(--color-primary)', backgroundColor: 'var(--color-surface-2)', color: 'var(--color-accent)' }}
            >
              {v.barber.avatar_url
                ? <Image src={v.barber.avatar_url} alt={v.barber.name} width={48} height={48} className="w-full h-full object-cover" />
                : v.barber.name.charAt(0)}
            </span>
            <span className="flex-1 font-semibold" style={{ color: 'var(--color-text)' }}>{v.barber.name}</span>
            <span className="text-right text-sm">
              <span className="block font-semibold" style={{ color: 'var(--color-accent)' }}>{formatPrice(v.price)}</span>
              <span className="block text-xs" style={{ color: 'var(--color-gray)' }}>{v.duration_minutes} min</span>
            </span>
          </Link>
        ))}
      </div>
    </main>
  )
}
