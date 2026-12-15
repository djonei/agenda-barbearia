'use client'

import Link from 'next/link'
import { useTenantHref } from '@/components/business-context'
import { artigoDaTela } from '@/conteudo/ajuda'

/** "?" ao lado do título da tela: abre o artigo da Ajuda que explica a tela (some se ainda não houver artigo) */
export function AtalhoAjuda({ tela }: { tela: string }) {
  const tenantHref = useTenantHref()
  const artigo = artigoDaTela(tela)
  if (!artigo) return null
  return (
    <Link
      href={tenantHref(`/admin/ajuda/${artigo.slug}`)}
      aria-label={`Ajuda: ${artigo.titulo}`}
      title="Ajuda sobre esta tela"
      className="inline-flex items-center justify-center w-7 h-7 rounded-full shrink-0 text-sm font-bold transition-colors"
      style={{ color: 'var(--color-gray)', border: '1px solid var(--color-border)' }}
    >
      ?
    </Link>
  )
}
