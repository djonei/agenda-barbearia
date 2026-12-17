'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useBusiness, useTenantHref } from '@/components/business-context'
import BrandLogo from '@/components/brand-logo'
import { useContornoDaLogo } from '@/components/logo-com-contorno'
import { temaTrocado } from '@/lib/business'

/** Logo do negócio; sem logo cadastrada, mostra a logo gerada na variação escolhida. A logo em imagem ganha contorno se sumir no fundo do tema. */
export default function BusinessLogo({ size = 'md', align = 'left' }: { size?: 'sm' | 'md'; align?: 'left' | 'center' }) {
  const b = useBusiness()
  const href = useTenantHref()
  const h = size === 'sm' ? 44 : 84
  const contorno = useContornoDaLogo(b.logo_url, b.theme === 'light' ? 'light' : 'dark', temaTrocado(b))

  return (
    <Link href={href()} className={`flex items-center gap-3 min-w-0 ${align === 'center' ? 'justify-center' : ''}`} aria-label={b.name}>
      {b.logo_url ? (
        <Image src={b.logo_url} alt={b.name} width={h * 3} height={h} className={`object-contain ${align === 'center' ? 'object-center' : 'object-left'}`} style={{ height: h, width: 'auto', maxWidth: size === 'sm' ? 160 : 'min(100%, 300px)', filter: contorno }} unoptimized priority />
      ) : (
        <BrandLogo business={b} variant={b.logo_variant ?? 1} size={size} align={align} />
      )}
    </Link>
  )
}
