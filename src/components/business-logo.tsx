'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useBusiness, useTenantHref } from '@/components/business-context'

/** Logo do negócio; sem logo cadastrada, mostra o nome em tipografia da marca. */
export default function BusinessLogo({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const b = useBusiness()
  const href = useTenantHref()
  const h = size === 'sm' ? 40 : 60

  return (
    <Link href={href()} className="flex items-center gap-3 min-w-0" aria-label={b.name}>
      {b.logo_url ? (
        <Image src={b.logo_url} alt={b.name} width={h * 2.4} height={h} className="object-contain" style={{ height: h, width: 'auto' }} unoptimized />
      ) : (
        <span
          className={`${size === 'sm' ? 'text-xl' : 'text-2xl sm:text-3xl'} leading-none tracking-wide truncate`}
          style={{ fontFamily: 'var(--font-heading)', color: 'var(--color-text)' }}
        >
          {b.name}
          <span className="block h-[3px] mt-1 w-10 rounded-full" style={{ backgroundColor: 'var(--color-primary)' }} />
        </span>
      )}
    </Link>
  )
}
