'use client'

import { createContext, useContext } from 'react'
import type { Business } from '@/lib/business'
import { tenantPath } from '@/lib/business'

const BusinessContext = createContext<Business | null>(null)

export function BusinessProvider({ business, children }: { business: Business; children: React.ReactNode }) {
  return <BusinessContext.Provider value={business}>{children}</BusinessContext.Provider>
}

export function useBusiness(): Business {
  const b = useContext(BusinessContext)
  if (!b) throw new Error('useBusiness fora de BusinessProvider')
  return b
}

/** Retorna uma função que monta links internos do negócio atual. */
export function useTenantHref(): (path?: string) => string {
  const b = useBusiness()
  return (path?: string) => tenantPath(b.slug, path)
}
