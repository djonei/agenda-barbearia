'use client'

import { useBusiness } from '@/components/business-context'
import { useMeuPapel } from '@/components/admin/ausencia'
import type { Perfil } from '@/lib/ajuda/tipos'

/** Perfil de quem está no painel, para mostrar só os artigos e trechos que valem para ele (nulo enquanto carrega) */
export function usePerfilAjuda(): Perfil | null {
  const business = useBusiness()
  const papel = useMeuPapel(business.id)
  if (papel.carregando) return null
  return papel.dono ? 'dono' : papel.meuBarberId ? 'profissional' : 'recepcao'
}
