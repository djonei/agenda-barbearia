'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { useBusiness, useTenantHref } from '@/components/business-context'
import { getMembershipFor } from '@/lib/staff'
import type { AreaHistorico } from '@/lib/historico'

/**
 * Relógio ao lado do título das telas de configuração: abre o Histórico já filtrado pela área
 * (e pelo profissional, na página dele em Equipe). Some para a recepção, que não vê o histórico.
 */
export function AtalhoHistorico({ area, profissional }: { area?: AreaHistorico | AreaHistorico[]; profissional?: string }) {
  const business = useBusiness()
  const tenantHref = useTenantHref()
  const [pode, setPode] = useState(false)
  useEffect(() => {
    let vivo = true
    getMembershipFor(createClient(), business.id).then((m) => {
      if (vivo) setPode(!!m && (m.role === 'owner' || !!m.barber_id))
    })
    return () => { vivo = false }
  }, [business.id])
  if (!pode) return null
  const busca = new URLSearchParams()
  if (area) busca.set('area', [area].flat().join(','))
  if (profissional) busca.set('profissional', profissional)
  const qs = busca.toString().replace(/%2C/g, ',')
  return (
    <Link
      href={tenantHref(`/admin/historico${qs ? `?${qs}` : ''}`)}
      aria-label="Histórico de alterações"
      title="Histórico de alterações"
      className="inline-flex items-center justify-center w-7 h-7 rounded-full shrink-0 transition-colors"
      style={{ color: 'var(--color-gray)', border: '1px solid var(--color-border)' }}
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <polyline points="3 3 3 8 8 8" />
        <polyline points="12 7 12 12 15 14" />
      </svg>
    </Link>
  )
}
